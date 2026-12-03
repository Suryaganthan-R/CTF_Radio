import { Router } from 'express';
import { z } from 'zod';
import * as svc from '../services/auth.js';
import { ah, parse } from '../lib/http.js';
import { authLimiter, strictLimiter } from '../middleware/security.js';
import { requireAuth } from '../middleware/auth.js';
import { RefreshToken, User, Bookmark, Reminder, Participation, DeviceToken, Notification, UserActivity, Achievement, Reaction, TeamMember, Team, CommunityPost, Comment, Writeup, RecruitmentPost, PasswordReset, Report, EmailVerification, StoredImage, TeamResult } from '../db/models/index.js';
import { serializeMe } from '../lib/serialize.js';
import { verifyPassword } from '../lib/crypto.js';
import { badRequest, unauthorized } from '../lib/errors.js';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';

export const auth = Router();
const meta = (req: import('express').Request) => ({ ip: req.ip ?? null, userAgent: req.get('user-agent') ?? null });

const password = z.string().min(10, 'Use at least 10 characters').max(128);
const username = z.string().trim().regex(/^[A-Za-z0-9_]{3,24}$/, '3-24 letters, numbers or underscores');
const registerBody = z.object({ email: z.string().trim().toLowerCase().email().max(254), username, password }).strict();
const loginBody = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(1).max(128) }).strict();

/** Email/password flows are disabled unless PASSWORD_AUTH_ENABLED=true (Google-only sign-in). */
const pw: import('express').RequestHandler = (_req, _res, next) => next(env.PASSWORD_AUTH_ENABLED ? undefined : new AppError(403, 'password_auth_disabled', 'Email and password sign-in is turned off. Continue with Google.'));

const out = (user: unknown, session: unknown) => ({ user: serializeMe((user as { toObject(): object }).toObject()), session });

auth.post('/register', pw, authLimiter, ah(async (req, res) => {
  const b = parse(registerBody, req.body);
  const r = await svc.register(b, meta(req));
  if ('verificationRequired' in r) return void res.status(202).json({ verificationRequired: true, email: r.email });
  res.status(201).json(out(r.user, r.session));
}));
const code6 = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');
auth.post('/verify-email', pw, authLimiter, ah(async (req, res) => {
  const b = parse(z.object({ email: z.string().trim().toLowerCase().email().max(254), code: code6 }).strict(), req.body);
  const { user, session } = await svc.verifyEmail(b.email, b.code, meta(req));
  res.json(out(user, session));
}));
auth.post('/resend-verification', pw, authLimiter, ah(async (req, res) => {
  const { email } = parse(z.object({ email: z.string().trim().toLowerCase().email().max(254) }).strict(), req.body);
  await svc.resendVerification(email);
  res.json({ ok: true });
}));
auth.post('/login', pw, authLimiter, ah(async (req, res) => {
  const b = parse(loginBody, req.body);
  const { user, session } = await svc.login(b.email, b.password, meta(req));
  res.json(out(user, session));
}));
auth.post('/google', authLimiter, ah(async (req, res) => {
  const { idToken } = parse(z.object({ idToken: z.string().min(20).max(4096) }).strict(), req.body);
  const { user, session } = await svc.loginWithGoogle(idToken, meta(req));
  res.json(out(user, session));
}));
auth.post('/refresh', authLimiter, ah(async (req, res) => {
  const { refreshToken } = parse(z.object({ refreshToken: z.string().min(20).max(200) }).strict(), req.body);
  const { user, session } = await svc.refresh(refreshToken, meta(req));
  res.json(out(user, session));
}));
auth.post('/logout', ah(async (req, res) => {
  const { refreshToken } = parse(z.object({ refreshToken: z.string().min(20).max(200) }).strict(), req.body);
  await svc.logout(refreshToken);
  res.json({ ok: true });
}));
auth.post('/logout-all', requireAuth, ah(async (req, res) => { await svc.logoutAll(req.user!.id); res.json({ ok: true }); }));

auth.post('/forgot-password', pw, strictLimiter, ah(async (req, res) => {
  const { email } = parse(z.object({ email: z.string().trim().toLowerCase().email().max(254) }).strict(), req.body);
  await svc.requestPasswordReset(email);
  res.json({ ok: true, message: 'If an account exists for that email, a reset code has been sent.', emailEnabled: svc.mailConfigured() });
}));
auth.post('/reset-password', pw, authLimiter, ah(async (req, res) => {
  const b = parse(z.object({ token: z.string().min(20).max(200), password }).strict(), req.body);
  await svc.resetPassword(b.token, b.password);
  res.json({ ok: true });
}));
auth.post('/change-password', pw, requireAuth, authLimiter, ah(async (req, res) => {
  const b = parse(z.object({ currentPassword: z.string().max(128).optional(), newPassword: password }).strict(), req.body);
  await svc.changePassword(req.user!.id, b.currentPassword, b.newPassword);
  res.json({ ok: true });
}));

auth.get('/sessions', requireAuth, ah(async (req, res) => {
  const rows = await RefreshToken.find({ user: req.user!.id, revokedAt: null, expiresAt: { $gt: new Date() } }, { family: 1, userAgent: 1, ip: 1, createdAt: 1 }).sort({ createdAt: -1 }).lean();
  res.json({ items: rows.map((r) => ({ id: String(r._id), device: r.userAgent, ip: r.ip, createdAt: r.createdAt })) });
}));
auth.delete('/sessions/:id', requireAuth, ah(async (req, res) => {
  const rec = await RefreshToken.findOne({ _id: parse(z.string().regex(/^[a-f\d]{24}$/i), req.params.id), user: req.user!.id });
  if (rec) await RefreshToken.updateMany({ family: rec.family }, { revokedAt: new Date() });
  res.json({ ok: true });
}));

/** Permanent account deletion. Requires password (or fresh Google token for Google-only accounts). All personal data and authored content is removed. */
auth.post('/delete-account', requireAuth, strictLimiter, ah(async (req, res) => {
  const b = parse(z.object({ password: z.string().max(128).optional(), idToken: z.string().max(4096).optional() }).strict(), req.body);
  const user = await User.findById(req.user!.id).select('+passwordHash');
  if (!user) throw unauthorized();
  if (user.passwordHash) { if (!b.password || !(await verifyPassword(b.password, user.passwordHash))) throw unauthorized('Password is incorrect'); }
  else { if (!b.idToken) throw badRequest('Re-authenticate with Google to delete your account'); const g = await svc.verifyGoogleToken(b.idToken); if (g.sub !== user.googleId) throw unauthorized('Google account mismatch'); }
  if (user.role === 'admin' && (await User.countDocuments({ role: 'admin', status: 'active' })) <= 1) throw badRequest('You are the only administrator; promote another admin first');
  const uid = user._id;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const owned = await Team.find({ owner: uid }, { _id: 1 }).session(session).lean();
      for (const t of owned) {
        const next = await TeamMember.findOne({ team: t._id, user: { $ne: uid }, status: 'active' }).sort({ role: 1, createdAt: 1 }).session(session);
        if (next) { await Team.updateOne({ _id: t._id }, { owner: next.user }, { session }); next.role = 'owner'; await next.save({ session }); }
        else { await Team.deleteOne({ _id: t._id }, { session }); await TeamMember.deleteMany({ team: t._id }, { session }); await RecruitmentPost.deleteMany({ team: t._id }, { session }); await TeamResult.deleteMany({ team: t._id }, { session }); await StoredImage.deleteOne({ kind: 'team', owner: t._id }, { session }); }
      }
      const mems = await TeamMember.find({ user: uid, status: 'active' }, { team: 1 }).session(session).lean();
      await TeamMember.deleteMany({ user: uid }, { session });
      for (const m of mems) await Team.updateOne({ _id: m.team }, { $inc: { memberCount: -1 } }, { session });
      const posts = await CommunityPost.find({ author: uid }, { _id: 1 }).session(session).lean();
      const wus = await Writeup.find({ author: uid }, { _id: 1 }).session(session).lean();
      const targets = [...posts, ...wus].map((p) => p._id);
      await Comment.deleteMany({ $or: [{ author: uid }, { targetId: { $in: targets } }] }, { session });
      await CommunityPost.deleteMany({ author: uid }, { session });
      await Writeup.deleteMany({ author: uid }, { session });
      await Reaction.deleteMany({ $or: [{ user: uid }, { targetId: { $in: targets } }] }, { session });
      await Promise.all([Bookmark, Reminder, Participation, DeviceToken, Notification, UserActivity, Achievement, RefreshToken, PasswordReset, RecruitmentPost, EmailVerification].map((M) => (M as typeof Bookmark).deleteMany({ $or: [{ user: uid }, { author: uid }] }, { session })));
      await Report.deleteMany({ reporter: uid }, { session });
      await StoredImage.deleteOne({ kind: 'user', owner: uid }, { session });
      await User.deleteOne({ _id: uid }, { session });
    });
  } finally { await session.endSession(); }
  await svc.audit(null, 'auth.account_deleted', { type: 'user', id: String(uid) }, {}, req.ip);
  res.json({ ok: true });
}));
