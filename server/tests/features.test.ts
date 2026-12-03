import { describe, it, expect, afterEach } from 'vitest';
import { api, useDb, signup } from './helpers.js';
import { User, Team, TeamMember, StoredImage } from '../src/db/models/index.js';
import { setMailer, loginWithGoogle } from '../src/services/auth.js';

useDb();

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const bin = (res: any, cb: (e: Error | null, b: Buffer) => void) => { const c: Buffer[] = []; res.on('data', (d: Buffer) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 2)]);

describe('email verification at sign-up', () => {
  afterEach(() => setMailer(null));
  const capture = () => { const sent: { to: string; text: string }[] = []; setMailer(async (to, _s, text) => { sent.push({ to, text }); }); return sent; };
  const codeOf = async (sent: { text: string }[]) => { await new Promise((r) => setTimeout(r, 20)); return /\b(\d{6})\b/.exec(sent.at(-1)!.text)![1]!; };
  const body = { email: 'new@example.com', username: 'new_user', password: 'correct-horse-battery' };

  it('does not sign in on register; verifying the emailed code does', async () => {
    const sent = capture();
    const r = await api().post('/v1/auth/register').send(body);
    expect(r.status).toBe(202); expect(r.body.verificationRequired).toBe(true); expect(r.body.session).toBeUndefined();
    const code = await codeOf(sent);
    expect((await api().post('/v1/auth/login').send({ email: body.email, password: body.password })).body.error.code).toBe('email_not_verified');
    expect((await api().post('/v1/auth/verify-email').send({ email: body.email, code: code === '000000' ? '111111' : '000000' })).status).toBe(400);
    const ok = await api().post('/v1/auth/verify-email').send({ email: body.email, code });
    expect(ok.status).toBe(200); expect(ok.body.session.accessToken).toBeTruthy();
    expect((await api().post('/v1/auth/verify-email').send({ email: body.email, code })).status).toBe(400); // single use
    expect((await api().post('/v1/auth/login').send({ email: body.email, password: body.password })).status).toBe(200);
  });
  it('locks the code after 5 wrong guesses', async () => {
    const sent = capture();
    await api().post('/v1/auth/register').send(body);
    const code = await codeOf(sent); const wrong = code === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i++) await api().post('/v1/auth/verify-email').send({ email: body.email, code: wrong });
    expect((await api().post('/v1/auth/verify-email').send({ email: body.email, code })).status).toBe(400);
  });
  it('lets an unconfirmed sign-up be restarted, and Google sign-in drops the squatter password', async () => {
    const sent = capture();
    await api().post('/v1/auth/register').send(body);
    expect((await api().post('/v1/auth/register').send({ ...body, username: 'renamed_1', password: 'another-long-password' })).status).toBe(202);
    expect(sent.length).toBe(2);
    const g = await loginWithGoogle('x'.repeat(30), {}, async () => ({ sub: 'g-1', email: body.email, name: null, picture: null }));
    expect(g.user.emailVerified).toBe(true);
    expect((await api().post('/v1/auth/login').send({ email: body.email, password: 'another-long-password' })).status).toBe(401);
  });
});

describe('profile picture upload', () => {
  it('stores, serves and removes an uploaded avatar; rejects non-images', async () => {
    const s = await signup();
    const bad = await api().put('/v1/me/avatar').set(s.auth).set('Content-Type', 'image/jpeg').send(Buffer.from('<script>alert(1)</script>-----'));
    expect(bad.status).toBe(400);
    const up = await api().put('/v1/me/avatar').set(s.auth).set('Content-Type', 'image/jpeg').send(JPEG);
    expect(up.status).toBe(200); expect(up.body.user.avatarUrl).toContain(`/v1/users/${s.id}/avatar`);
    const got = await api().get(`/v1/users/${s.id}/avatar`).buffer(true).parse(bin);
    expect(got.status).toBe(200); expect(got.headers['content-type']).toBe('image/jpeg'); expect(Buffer.compare(got.body, JPEG)).toBe(0);
    expect((await api().put('/v1/me/avatar').send(JPEG).set('Content-Type', 'image/jpeg')).status).toBe(401);
    const del = await api().delete('/v1/me/avatar').set(s.auth);
    expect(del.body.user.avatarUrl).toBeNull(); expect((await api().get(`/v1/users/${s.id}/avatar`)).status).toBe(404);
  });
  it('rejects oversized uploads', async () => {
    const s = await signup();
    const r = await api().put('/v1/me/avatar').set(s.auth).set('Content-Type', 'image/png').send(Buffer.concat([PNG, Buffer.alloc(1_100_000)]));
    expect(r.status).toBe(413);
  });
});

describe('team editing, captain, logo and analytics', () => {
  async function setup() {
    const owner = await signup(); const mate = await signup(); const outsider = await signup();
    const t = await api().post('/v1/teams').set(owner.auth).send({ name: 'Alpha', description: 'orig', categories: ['web'] });
    const id = t.body.team.id as string;
    await TeamMember.create({ team: id, user: mate.id, role: 'member', status: 'active' }); await Team.updateOne({ _id: id }, { $inc: { memberCount: 1 } });
    return { owner, mate, outsider, id };
  }
  it('PATCH edits only the sent fields, enforces permissions and unique names', async () => {
    const { owner, mate, id } = await setup();
    const r = await api().patch(`/v1/teams/${id}`).set(owner.auth).send({ name: 'Alpha Prime' });
    expect(r.status).toBe(200); expect(r.body.team.name).toBe('Alpha Prime'); expect(r.body.team.description).toBe('orig'); expect(r.body.team.categories).toEqual(['web']);
    expect((await api().patch(`/v1/teams/${id}`).set(mate.auth).send({ description: 'x' })).status).toBe(403);
    await api().post('/v1/teams').set(owner.auth).send({ name: 'Beta' });
    expect((await api().patch(`/v1/teams/${id}`).set(owner.auth).send({ name: 'beta' })).status).toBe(409);
    expect((await api().patch(`/v1/teams/${id}`).set(owner.auth).send({ maxMembers: 1 })).status).toBe(400);
  });
  it('transfers captaincy (ownership) to a member; the old owner becomes admin', async () => {
    const { owner, mate, id } = await setup();
    expect((await api().post(`/v1/teams/${id}/transfer`).set(mate.auth).send({ userId: mate.id })).status).toBe(403);
    expect((await api().post(`/v1/teams/${id}/transfer`).set(owner.auth).send({ userId: mate.id })).status).toBe(200);
    const m = await api().get(`/v1/teams/${id}/members`).set(mate.auth);
    expect(m.body.items.find((x: any) => x.userId === mate.id).role).toBe('owner'); expect(m.body.items.find((x: any) => x.userId === owner.id).role).toBe('admin');
  });
  it('uploads a team logo (managers only) and serves it', async () => {
    const { owner, mate, id } = await setup();
    expect((await api().put(`/v1/teams/${id}/logo`).set(mate.auth).set('Content-Type', 'image/png').send(PNG)).status).toBe(403);
    const r = await api().put(`/v1/teams/${id}/logo`).set(owner.auth).set('Content-Type', 'image/png').send(PNG);
    expect(r.status).toBe(200); expect(r.body.team.logoUrl).toContain(`/v1/teams/${id}/logo`);
    expect((await api().get(`/v1/teams/${id}/logo`)).headers['content-type']).toBe('image/png');
    const d = await api().delete(`/v1/teams/${id}/logo`).set(owner.auth);
    expect(d.body.team.logoUrl).toBeNull(); expect(await StoredImage.countDocuments({ kind: 'team' })).toBe(0);
  });
  it('records results and derives analytics', async () => {
    const { owner, mate, outsider, id } = await setup();
    const add = (b: object) => api().post(`/v1/teams/${id}/results`).set(owner.auth).send(b);
    expect((await api().post(`/v1/teams/${id}/results`).set(outsider.auth).send({ eventTitle: 'X', eventDate: '2025-01-01' })).status).toBe(403);
    expect((await add({ eventTitle: 'No date' })).status).toBe(400);
    expect((await add({ eventTitle: 'Bad', eventDate: '2025-01-01', place: 9, totalTeams: 3 })).status).toBe(400);
    expect((await add({ eventTitle: 'Stranger', eventDate: '2025-01-01', players: [outsider.id] })).status).toBe(400);
    await add({ eventTitle: 'CTF A', eventDate: '2024-03-01', place: 50, totalTeams: 100, score: 500, ratingPoints: 1.5, solved: 6, categories: [{ category: 'web', solved: 4 }, { category: 'crypto', solved: 2 }], players: [owner.id, mate.id] });
    await add({ eventTitle: 'CTF B', eventDate: '2024-09-01', place: 5, totalTeams: 200, score: 1500, ratingPoints: 12, solved: 14, categories: [{ category: 'web', solved: 9 }], players: [owner.id] });
    const c = await add({ eventTitle: 'CTF C', eventDate: '2025-02-01', place: 2, totalTeams: 300, solved: 20 });
    expect(c.status).toBe(201);
    const a = (await api().get(`/v1/teams/${id}/analytics`)).body.analytics;
    expect(a.summary).toMatchObject({ events: 3, bestPlace: 2, podiums: 1, top10: 2, totalScore: 2000, totalSolved: 40, ratingPoints: 13.5 });
    expect(a.summary.avgPlace).toBeCloseTo(19, 0); expect(a.timeline.map((x: any) => x.eventTitle)).toEqual(['CTF A', 'CTF B', 'CTF C']);
    expect(a.byYear.map((y: any) => y.year)).toEqual([2025, 2024]);
    expect(a.strongestCategory).toBe('web'); expect(a.players[0]).toMatchObject({ username: expect.any(String), events: 2 });
    const upd = await api().patch(`/v1/teams/${id}/results/${c.body.result.id}`).set(owner.auth).send({ place: 1 });
    expect(upd.body.result.place).toBe(1);
    expect((await api().delete(`/v1/teams/${id}/results/${c.body.result.id}`).set(owner.auth)).status).toBe(200);
    expect((await api().get(`/v1/teams/${id}/results`)).body.items).toHaveLength(2);
  });
});

describe('google-only sign-in', () => {
  it('promotes ADMIN_EMAILS on Google sign-in, including existing accounts', async () => {
    const g = (email: string) => async () => ({ sub: 'g-' + email, email, name: null, picture: null });
    const a = await loginWithGoogle('x'.repeat(30), {}, g('root-admin@example.com'));
    expect(a.user.role).toBe('admin');
    await User.updateOne({ _id: a.user._id }, { role: 'user' });
    expect((await loginWithGoogle('x'.repeat(30), {}, g('root-admin@example.com'))).user.role).toBe('admin');
    expect((await loginWithGoogle('x'.repeat(30), {}, g('someone@example.com'))).user.role).toBe('user');
  });
});
