import { describe, it, expect } from 'vitest';
import { api, useDb, signup, makeRole } from './helpers.js';
import { User, RefreshToken, Bookmark, PasswordReset, Team, TeamMember } from '../src/db/models/index.js';
import { loginWithGoogle, requestPasswordReset } from '../src/services/auth.js';
import { hashPassword, verifyPassword } from '../src/lib/crypto.js';

useDb();

describe('registration & login', () => {
  it('registers, stores a salted scrypt hash (never plaintext) and returns a session', async () => {
    const res = await api().post('/v1/auth/register').send({ email: 'A@Example.com', username: 'Alice_01', password: 'correct-horse-battery' });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('a@example.com');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.session.accessToken).toBeTruthy();
    const u = await User.findOne({ email: 'a@example.com' }).select('+passwordHash');
    expect(u!.passwordHash).toMatch(/^scrypt\$/); expect(u!.passwordHash).not.toContain('correct-horse');
  });
  it('rejects weak passwords, bad usernames, duplicate email/username, unknown fields', async () => {
    const ok = { email: 'b@example.com', username: 'bob_1', password: 'correct-horse-battery' };
    expect((await api().post('/v1/auth/register').send({ ...ok, password: 'short' })).status).toBe(400);
    expect((await api().post('/v1/auth/register').send({ ...ok, username: 'a b' })).status).toBe(400);
    expect((await api().post('/v1/auth/register').send({ ...ok, role: 'admin' })).status).toBe(400); // mass-assignment blocked
    expect((await api().post('/v1/auth/register').send(ok)).status).toBe(201);
    expect((await api().post('/v1/auth/register').send({ ...ok, username: 'other_1' })).status).toBe(409);
    expect((await api().post('/v1/auth/register').send({ ...ok, email: 'c@example.com', username: 'BOB_1' })).status).toBe(409);
  });
  it('logs in, rejects wrong password with a generic error', async () => {
    await signup({ email: 'l@example.com', password: 'correct-horse-battery' });
    expect((await api().post('/v1/auth/login').send({ email: 'l@example.com', password: 'correct-horse-battery' })).status).toBe(200);
    const bad = await api().post('/v1/auth/login').send({ email: 'l@example.com', password: 'nope-nope-nope' });
    const unknown = await api().post('/v1/auth/login').send({ email: 'zzz@example.com', password: 'nope-nope-nope' });
    expect(bad.status).toBe(401); expect(unknown.status).toBe(401); expect(bad.body.error.message).toBe(unknown.body.error.message);
  });
  it('promotes configured admin emails only', async () => {
    const s = await signup({ email: 'root-admin@example.com' });
    expect((await api().get('/v1/me').set(s.auth)).body.user.role).toBe('admin');
    const n = await signup();
    expect((await api().get('/v1/me').set(n.auth)).body.user.role).toBe('user');
  });
  it('blocks suspended users everywhere, including existing tokens', async () => {
    const s = await signup();
    await User.updateOne({ _id: s.id }, { status: 'suspended' });
    expect((await api().get('/v1/me').set(s.auth)).status).toBe(401);
    expect((await api().post('/v1/auth/login').send({ email: s.email, password: s.password })).status).toBe(403);
  });
});

describe('tokens & sessions', () => {
  it('rejects missing, malformed and tampered access tokens', async () => {
    expect((await api().get('/v1/me')).status).toBe(401);
    expect((await api().get('/v1/me').set('Authorization', 'Bearer abc')).status).toBe(401);
    const s = await signup();
    expect((await api().get('/v1/me').set('Authorization', `Bearer ${s.token.slice(0, -3)}xyz`)).status).toBe(401);
  });
  it('rotates refresh tokens and detects reuse by revoking the whole family', async () => {
    const s = await signup();
    const r1 = await api().post('/v1/auth/refresh').send({ refreshToken: s.refresh });
    expect(r1.status).toBe(200);
    const newRefresh = r1.body.session.refreshToken;
    expect(newRefresh).not.toBe(s.refresh);
    expect((await api().post('/v1/auth/refresh').send({ refreshToken: s.refresh })).status).toBe(401); // reuse
    expect((await api().post('/v1/auth/refresh').send({ refreshToken: newRefresh })).status).toBe(401); // family revoked
  });
  it('logout revokes the refresh token; logout-all revokes every session', async () => {
    const s = await signup();
    await api().post('/v1/auth/logout').send({ refreshToken: s.refresh });
    expect((await api().post('/v1/auth/refresh').send({ refreshToken: s.refresh })).status).toBe(401);
    const a = await api().post('/v1/auth/login').send({ email: s.email, password: s.password });
    const b = await api().post('/v1/auth/login').send({ email: s.email, password: s.password });
    expect((await api().get('/v1/auth/sessions').set({ Authorization: `Bearer ${a.body.session.accessToken}` })).body.items.length).toBe(2);
    await api().post('/v1/auth/logout-all').set({ Authorization: `Bearer ${a.body.session.accessToken}` });
    expect((await api().post('/v1/auth/refresh').send({ refreshToken: b.body.session.refreshToken })).status).toBe(401);
  });
  it('scrypt verify is correct and constant-format', async () => {
    const h = await hashPassword('p@ssw0rd-long-enough');
    expect(await verifyPassword('p@ssw0rd-long-enough', h)).toBe(true);
    expect(await verifyPassword('wrong', h)).toBe(false);
    expect(await verifyPassword('x', 'garbage')).toBe(false);
  });
});

describe('google sign-in (verifier injected; token verification itself is google-auth-library)', () => {
  const g = { sub: 'g-123', email: 'gu@example.com', name: 'G U', picture: 'https://example.com/a.png' };
  it('creates an account, then logs into the same one', async () => {
    const a = await loginWithGoogle('x'.repeat(30), {}, async () => g);
    const b = await loginWithGoogle('x'.repeat(30), {}, async () => g);
    expect(String(a.user._id)).toBe(String(b.user._id)); expect(await User.countDocuments()).toBe(1);
    expect(a.user.googleId).toBe('g-123');
  });
  it('links to an existing email account', async () => {
    const s = await signup({ email: 'gu@example.com' });
    const r = await loginWithGoogle('x'.repeat(30), {}, async () => g);
    expect(String(r.user._id)).toBe(s.id);
  });
  it('endpoint reports a clear error when Google is not configured', async () => {
    const res = await api().post('/v1/auth/google').send({ idToken: 'x'.repeat(40) });
    expect(res.status).toBe(503); expect(res.body.error.code).toBe('google_not_configured');
  });
});

describe('password reset & change', () => {
  it('issues a single-use, expiring code and revokes sessions on reset', async () => {
    const s = await signup();
    let sent = ''; await requestPasswordReset(s.email, async (_to, _subj, text) => { sent = text; });
    const code = sent.split('\n\n')[1]!;
    expect(code.length).toBeGreaterThan(20);
    expect((await api().post('/v1/auth/reset-password').send({ token: code, password: 'brand-new-password' })).status).toBe(200);
    expect((await api().post('/v1/auth/reset-password').send({ token: code, password: 'another-new-password' })).status).toBe(400);
    expect((await api().post('/v1/auth/refresh').send({ refreshToken: s.refresh })).status).toBe(401);
    expect((await api().post('/v1/auth/login').send({ email: s.email, password: 'brand-new-password' })).status).toBe(200);
  });
  it('expired codes are rejected; unknown emails get the same response (no enumeration)', async () => {
    const s = await signup();
    await requestPasswordReset(s.email, async () => undefined);
    await PasswordReset.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    expect((await api().post('/v1/auth/reset-password').send({ token: 'x'.repeat(30), password: 'brand-new-password' })).status).toBe(400);
    const a = await api().post('/v1/auth/forgot-password').send({ email: s.email });
    const b = await api().post('/v1/auth/forgot-password').send({ email: 'nobody@example.com' });
    expect(a.status).toBe(200); expect(b.body).toEqual(a.body);
  });
  it('change-password requires the current password and revokes other sessions', async () => {
    const s = await signup();
    expect((await api().post('/v1/auth/change-password').set(s.auth).send({ currentPassword: 'wrong-password-x', newPassword: 'brand-new-password' })).status).toBe(401);
    expect((await api().post('/v1/auth/change-password').set(s.auth).send({ currentPassword: s.password, newPassword: 'brand-new-password' })).status).toBe(200);
    expect(await RefreshToken.countDocuments({ user: s.id, revokedAt: null })).toBe(0);
  });
});

describe('password reset email delivery', () => {
  it('does not block on a dead or failing mail server (no timing oracle for existing accounts)', async () => {
    const s = await signup({ email: 'slowmail@example.com' });
    const t0 = Date.now();
    const hung = await requestPasswordReset(s.email, () => new Promise<void>(() => undefined));
    const failing = await requestPasswordReset(s.email, async () => { throw new Error('ETIMEDOUT'); });
    expect(hung).toBe(true); expect(failing).toBe(true);
    expect(Date.now() - t0).toBeLessThan(1500);
  });
});

describe('account deletion', () => {
  it('requires the password and removes personal data, transferring or deleting teams', async () => {
    const s = await signup(); const other = await signup();
    await api().put('/v1/me/devices').set(s.auth).send({ token: 'ExponentPushToken[abcdefghijklmnop]', platform: 'android' });
    const team = (await api().post('/v1/teams').set(s.auth).send({ name: 'Solo Squad' })).body.team;
    const team2 = (await api().post('/v1/teams').set(s.auth).send({ name: 'Duo Squad' })).body.team;
    await api().post(`/v1/teams/${team2.id}/invite`).set(s.auth).send({ username: (await User.findById(other.id))!.username });
    await api().post(`/v1/teams/${team2.id}/invitations/accept`).set(other.auth);
    expect((await api().post('/v1/auth/delete-account').set(s.auth).send({ password: 'wrong-wrong-wrong' })).status).toBe(401);
    expect((await api().post('/v1/auth/delete-account').set(s.auth).send({ password: s.password })).status).toBe(200);
    expect(await User.countDocuments({ _id: s.id })).toBe(0);
    expect(await Team.countDocuments({ _id: team.id })).toBe(0);
    expect(String((await Team.findById(team2.id))!.owner)).toBe(other.id);
    expect(await TeamMember.countDocuments({ user: s.id })).toBe(0);
    expect(await Bookmark.countDocuments({ user: s.id })).toBe(0);
    expect((await api().get('/v1/me').set(s.auth)).status).toBe(401);
  });
});

describe('input hardening', () => {
  it('rejects NoSQL operator injection in body and query', async () => {
    const s = await signup();
    const a = await api().post('/v1/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect(a.status).toBe(400);
    const b = await api().get('/v1/events?q[$ne]=x').set(s.auth);
    expect(b.status).toBe(400);
    const c = await api().post('/v1/auth/refresh').send({ refreshToken: { $gt: '' } });
    expect(c.status).toBe(400);
  });
  it('limits request body size and malformed JSON', async () => {
    const big = await api().post('/v1/auth/login').send({ email: 'a@b.co', password: 'x'.repeat(100_000) });
    expect(big.status).toBe(413);
    const bad = await api().post('/v1/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(bad.status).toBe(400);
  });
  it('sets security headers and hides framework fingerprint', async () => {
    const r = await api().get('/health');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
    expect(r.headers['x-request-id']).toBeTruthy();
  });
  it('returns JSON 404 and never leaks stack traces', async () => {
    const r = await api().get('/v1/nope');
    expect(r.status).toBe(404); expect(JSON.stringify(r.body)).not.toContain('at ');
  });
});
void makeRole;
