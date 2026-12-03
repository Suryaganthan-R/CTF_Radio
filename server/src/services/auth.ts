import { OAuth2Client } from 'google-auth-library';
import nodemailer from 'nodemailer';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { hashPassword, randomToken, sha256, verifyPassword } from '../lib/crypto.js';
import { badRequest, conflict, unauthorized, AppError } from '../lib/errors.js';
import { signAccess } from '../middleware/auth.js';
import { User, RefreshToken, PasswordReset, AuditLog } from '../db/models/index.js';

type UserLike = { _id: Types.ObjectId; role: string };
export interface Meta { ip?: string | null; userAgent?: string | null }

async function issueSession(user: UserLike, meta: Meta, family: string = randomUUID()) {
  const refresh = randomToken(48);
  await RefreshToken.create({
    user: user._id, tokenHash: sha256(refresh), family,
    expiresAt: new Date(Date.now() + env.REFRESH_TTL_DAYS * 86_400_000),
    userAgent: meta.userAgent?.slice(0, 200) ?? null, ip: meta.ip ?? null,
  });
  return { accessToken: signAccess({ id: String(user._id), role: user.role }), refreshToken: refresh, expiresIn: env.ACCESS_TTL_SECONDS };
}

export async function audit(actor: string | null, action: string, target?: { type: string; id: string }, meta: object = {}, ip?: string | null) {
  await AuditLog.create({ actor, action, targetType: target?.type ?? null, targetId: target?.id ?? null, meta, ip: ip ?? null });
}

const isAdminEmail = (email: string) => env.ADMIN_EMAILS.map((e) => e.toLowerCase()).includes(email.toLowerCase());

export async function register(input: { email: string; username: string; password: string }, meta: Meta) {
  const email = input.email.toLowerCase();
  const [e, u] = await Promise.all([User.exists({ email }), User.exists({ usernameLower: input.username.toLowerCase() })]);
  if (e) throw conflict('An account with this email already exists');
  if (u) throw conflict('That username is taken');
  const user = await User.create({ email, username: input.username, usernameLower: input.username.toLowerCase(), passwordHash: await hashPassword(input.password), role: isAdminEmail(email) ? 'admin' : 'user' });
  await audit(String(user._id), 'auth.register', { type: 'user', id: String(user._id) }, {}, meta.ip);
  return { user, session: await issueSession(user, meta) };
}

export async function login(emailIn: string, password: string, meta: Meta) {
  const user = await User.findOne({ email: emailIn.toLowerCase() }).select('+passwordHash');
  // Always burn a hash comparison to equalize timing between unknown email and wrong password.
  const ok = user?.passwordHash ? await verifyPassword(password, user.passwordHash) : (await hashPassword(password), false);
  if (!user || !ok) throw unauthorized('Invalid email or password');
  if (user.status !== 'active') throw new AppError(403, 'suspended', 'This account has been suspended');
  if (isAdminEmail(user.email) && user.role !== 'admin') { user.role = 'admin'; }
  user.lastLoginAt = new Date();
  await user.save();
  await audit(String(user._id), 'auth.login', undefined, {}, meta.ip);
  return { user, session: await issueSession(user, meta) };
}

const googleClient = new OAuth2Client();
export async function verifyGoogleToken(idToken: string) {
  if (!env.GOOGLE_CLIENT_IDS.length) throw new AppError(503, 'google_not_configured', 'Google sign-in is not configured on this server');
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_IDS });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email || !p.email_verified) throw new Error('unverified');
    return { sub: p.sub, email: p.email.toLowerCase(), name: p.name ?? null, picture: p.picture ?? null };
  } catch { throw unauthorized('Google sign-in failed'); }
}

function suggestUsername(email: string) { return email.split('@')[0]!.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16) || 'player'; }

export async function loginWithGoogle(idToken: string, meta: Meta, verify = verifyGoogleToken) {
  const g = await verify(idToken);
  let user = await User.findOne({ $or: [{ googleId: g.sub }, { email: g.email }] });
  if (user && user.status !== 'active') throw new AppError(403, 'suspended', 'This account has been suspended');
  if (!user) {
    const base = suggestUsername(g.email);
    let username = base.length >= 3 ? base : base + 'ctf';
    for (let i = 0; await User.exists({ usernameLower: username.toLowerCase() }); i++) username = `${base}${Math.floor(1000 + Math.random() * 9000)}`.slice(0, 24);
    user = await User.create({ email: g.email, username, usernameLower: username.toLowerCase(), googleId: g.sub, avatarUrl: g.picture, role: isAdminEmail(g.email) ? 'admin' : 'user' });
    await audit(String(user._id), 'auth.register.google', undefined, {}, meta.ip);
  } else if (!user.googleId) { user.googleId = g.sub; }
  user.lastLoginAt = new Date();
  await user.save();
  return { user, session: await issueSession(user, meta) };
}

/** Rotating refresh tokens with reuse detection: presenting a revoked token revokes the whole family. */
export async function refresh(token: string, meta: Meta) {
  const rec = await RefreshToken.findOne({ tokenHash: sha256(token) });
  if (!rec) throw unauthorized('Invalid refresh token');
  if (rec.revokedAt) {
    await RefreshToken.updateMany({ family: rec.family, revokedAt: null }, { revokedAt: new Date() });
    await audit(String(rec.user), 'auth.refresh_reuse_detected', undefined, { family: rec.family }, meta.ip);
    throw unauthorized('Session expired, please sign in again');
  }
  if (+rec.expiresAt < Date.now()) throw unauthorized('Session expired');
  const user = await User.findById(rec.user);
  if (!user || user.status !== 'active') throw unauthorized('Account unavailable');
  const claimed = await RefreshToken.findOneAndUpdate({ _id: rec._id, revokedAt: null }, { revokedAt: new Date() });
  if (!claimed) throw unauthorized('Session expired, please sign in again'); // lost a race => treat as reuse
  return { user, session: await issueSession(user, meta, rec.family) };
}

export async function logout(token: string) { await RefreshToken.updateOne({ tokenHash: sha256(token), revokedAt: null }, { revokedAt: new Date() }); }
export async function logoutAll(userId: string) { await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() }); }

export async function changePassword(userId: string, current: string | undefined, next: string) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw unauthorized();
  if (user.passwordHash) {
    if (!current || !(await verifyPassword(current, user.passwordHash))) throw unauthorized('Current password is incorrect');
  }
  user.passwordHash = await hashPassword(next);
  await user.save();
  await logoutAll(userId);
  await audit(userId, 'auth.password_change');
}

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
export const mailConfigured = () => !!env.SMTP_URL;
async function sendMail(to: string, subject: string, text: string) {
  transport ??= nodemailer.createTransport({ url: env.SMTP_URL, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
  await transport.sendMail({ from: env.MAIL_FROM, to, subject, text });
}

/** Always responds the same to prevent account enumeration. Returns whether an email was actually dispatched (for diagnostics/tests only). */
export async function requestPasswordReset(emailIn: string, send = sendMail): Promise<boolean> {
  const user = await User.findOne({ email: emailIn.toLowerCase(), status: 'active' });
  if (!user) return false;
  if (!mailConfigured() && send === sendMail) { logger.error('password reset requested but SMTP_URL is not configured; no email sent'); return false; }
  const token = randomToken(32);
  await PasswordReset.create({ user: user._id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60_000) });
  // Dispatch in the background: awaiting SMTP would make the response time (and failures) differ between existing and
  // unknown accounts, leaking which emails are registered, and a dead mail server must not stall the request.
  void Promise.resolve(send(user.email, 'CTF Radio password reset', `Use this code in the app to reset your password (valid 30 minutes):\n\n${token}\n\nIf you did not request this, ignore this email.`))
    .catch((err: unknown) => logger.error({ err: String((err as Error)?.message ?? err), userId: String(user._id) }, 'password reset email failed to send'));
  await audit(String(user._id), 'auth.password_reset_requested');
  return true;
}
export async function resetPassword(token: string, newPassword: string) {
  const rec = await PasswordReset.findOneAndUpdate({ tokenHash: sha256(token), usedAt: null, expiresAt: { $gt: new Date() } }, { usedAt: new Date() });
  if (!rec) throw badRequest('Reset code is invalid or expired');
  const user = await User.findById(rec.user).select('+passwordHash');
  if (!user) throw badRequest('Reset code is invalid or expired');
  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  await logoutAll(String(user._id));
  await audit(String(user._id), 'auth.password_reset');
}
