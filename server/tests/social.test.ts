import { describe, it, expect } from 'vitest';
import { api, useDb, signup, makeRole } from './helpers.js';
import { User, Report, CommunityPost, Notification, Team } from '../src/db/models/index.js';

useDb();
const nameOf = async (id: string) => (await User.findById(id))!.username;

describe('authorization & admin RBAC', () => {
  it('admin endpoints require auth then role', async () => {
    const u = await signup(); const m = await signup(); const a = await signup();
    await makeRole(m.id, 'moderator'); await makeRole(a.id, 'admin');
    for (const path of ['/v1/admin/health', '/v1/admin/users', '/v1/admin/errors', '/v1/admin/audit', '/v1/admin/sync/runs', '/v1/admin/announcements']) {
      expect((await api().get(path)).status, path).toBe(401);
      expect((await api().get(path).set(u.auth)).status, path).toBe(403);
      expect((await api().get(path).set(m.auth)).status, path + ' mod').toBe(403);
      expect((await api().get(path).set(a.auth)).status, path + ' admin').toBe(200);
    }
    expect((await api().post('/v1/admin/sync/run').set(u.auth)).status).toBe(403);
    expect((await api().get('/v1/admin/reports').set(u.auth)).status).toBe(403);
    expect((await api().get('/v1/admin/reports').set(m.auth)).status).toBe(200);
  });
  it('role changes take effect immediately; admins cannot modify themselves; suspension kills sessions', async () => {
    const a = await signup(); const u = await signup(); await makeRole(a.id, 'admin');
    expect((await api().patch(`/v1/admin/users/${a.id}`).set(a.auth).send({ role: 'user' })).status).toBe(403);
    expect((await api().patch(`/v1/admin/users/${u.id}`).set(a.auth).send({ role: 'moderator' })).status).toBe(200);
    expect((await api().get('/v1/admin/reports').set(u.auth)).status).toBe(200);
    expect((await api().patch(`/v1/admin/users/${u.id}`).set(a.auth).send({ status: 'suspended' })).status).toBe(200);
    expect((await api().get('/v1/me').set(u.auth)).status).toBe(401);
    expect((await api().post('/v1/auth/refresh').send({ refreshToken: u.refresh })).status).toBe(401);
    expect((await api().patch(`/v1/admin/users/${u.id}`).set(a.auth).send({ role: 'superuser' })).status).toBe(400);
  });
  it('admin health reports DB and sync state truthfully', async () => {
    const a = await signup(); await makeRole(a.id, 'admin');
    const h = (await api().get('/v1/admin/health').set(a.auth)).body;
    expect(h.database.ok).toBe(true); expect(h.database.replicaSet).toBe('rs0'); expect(h.sync.stale).toBe(true);
  });
  it('announcements: admin creates with push fan-out; public can read active ones', async () => {
    const a = await signup(); const u = await signup(); await makeRole(a.id, 'admin');
    const r = await api().post('/v1/admin/announcements').set(a.auth).send({ title: 'Maintenance', body: 'Short downtime tonight', push: true });
    expect(r.status).toBe(201); expect(r.body.delivered).toBe(2);
    expect(await Notification.countDocuments({ user: u.id, type: 'announcements' })).toBe(1);
    expect((await api().get('/v1/announcements')).body.items).toHaveLength(1);
    await api().patch(`/v1/admin/announcements/${r.body.id}`).set(a.auth).send({ active: false });
    expect((await api().get('/v1/announcements')).body.items).toHaveLength(0);
  });
});

describe('teams', () => {
  it('create → request → approve → members; enforces permissions and capacity', async () => {
    const o = await signup(); const j = await signup(); const x = await signup();
    const t = (await api().post('/v1/teams').set(o.auth).send({ name: 'NullByte', categories: ['web', 'crypto'], maxMembers: 2 })).body.team;
    expect((await api().post('/v1/teams').set(j.auth).send({ name: 'nullbyte' })).status).toBe(409);
    expect((await api().post(`/v1/teams/${t.id}/join`).set(j.auth)).body.status).toBe('requested');
    expect((await api().post(`/v1/teams/${t.id}/members/${j.id}/approve`).set(x.auth)).status).toBe(403);
    expect((await api().post(`/v1/teams/${t.id}/members/${j.id}/approve`).set(o.auth)).body.status).toBe('active');
    expect((await Team.findById(t.id))!.memberCount).toBe(2);
    expect((await api().post(`/v1/teams/${t.id}/join`).set(x.auth)).status).toBe(400); // full
    expect((await api().get(`/v1/teams/${t.id}/members`)).body.items).toHaveLength(2);
    expect((await api().patch(`/v1/teams/${t.id}`).set(j.auth).send({ description: 'hax' })).status).toBe(403);
    expect((await api().delete(`/v1/teams/${t.id}`).set(j.auth)).status).toBe(403);
    expect((await api().post(`/v1/teams/${t.id}/leave`).set(o.auth)).status).toBe(400);
    expect((await api().post(`/v1/teams/${t.id}/leave`).set(j.auth)).status).toBe(200);
    expect((await Team.findById(t.id))!.memberCount).toBe(1);
  });
  it('invites by username; invitee accepts; contact only visible to members; search works', async () => {
    const o = await signup(); const i = await signup(); const out = await signup();
    const t = (await api().post('/v1/teams').set(o.auth).send({ name: 'RedPwn', contact: 'discord:red', organization: 'MIT', categories: ['pwn'] })).body.team;
    await api().post(`/v1/teams/${t.id}/invite`).set(o.auth).send({ username: await nameOf(i.id) });
    expect((await api().get('/v1/teams/invitations').set(i.auth)).body.items).toHaveLength(1);
    expect((await api().get(`/v1/teams/${t.id}`).set(out.auth)).body.team.contact).toBeUndefined();
    await api().post(`/v1/teams/${t.id}/invitations/accept`).set(i.auth);
    expect((await api().get(`/v1/teams/${t.id}`).set(i.auth)).body.team.contact).toBe('discord:red');
    expect((await api().get('/v1/teams?q=red')).body.items).toHaveLength(1);
    expect((await api().get('/v1/teams?q=mit')).body.items).toHaveLength(1);
    expect((await api().get('/v1/teams?category=web')).body.items).toHaveLength(0);
    expect((await api().get('/v1/teams/mine').set(i.auth)).body.items).toHaveLength(1);
  });
  it('recruitment posts: managers only for team posts, listing, filtering, closing', async () => {
    const o = await signup(); const x = await signup();
    const t = (await api().post('/v1/teams').set(o.auth).send({ name: 'BlueHats' })).body.team;
    const body = { title: 'Need a web player', body: 'Looking for someone strong at web.', skills: ['web'] };
    expect((await api().post('/v1/recruitment').set(x.auth).send({ ...body, teamId: t.id })).status).toBe(403);
    const p = await api().post('/v1/recruitment').set(o.auth).send({ ...body, teamId: t.id });
    expect(p.status).toBe(201); expect(p.body.post.kind).toBe('team_hiring');
    const mine = await api().post('/v1/recruitment').set(x.auth).send({ title: 'Student seeking team', body: 'Beginner in crypto, eager to learn.', skills: ['crypto'] });
    expect(mine.body.post.kind).toBe('player_seeking');
    expect((await api().get('/v1/recruitment?skill=web')).body.items).toHaveLength(1);
    expect((await api().get('/v1/recruitment')).body.items).toHaveLength(2);
    expect((await api().post(`/v1/recruitment/${mine.body.post.id}/close`).set(o.auth)).status).toBe(403);
    await api().post(`/v1/recruitment/${mine.body.post.id}/close`).set(x.auth);
    expect((await api().get('/v1/recruitment')).body.items).toHaveLength(1);
  });
});

describe('community, writeups, reports, moderation', () => {
  it('posts: create, feed with cursor pagination, like/unlike idempotent, comment, owner-only delete', async () => {
    const a = await signup(); const b = await signup();
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push((await api().post('/v1/community/posts').set(a.auth).send({ title: `Post ${i}`, body: 'hello world', tags: ['htb'] })).body.post.id);
    const p1 = await api().get('/v1/community/posts?limit=3');
    const p2 = await api().get(`/v1/community/posts?limit=3&cursor=${p1.body.nextCursor}`);
    expect(p1.body.items.map((x: any) => x.title)).toEqual(['Post 4', 'Post 3', 'Post 2']);
    expect(p2.body.items.map((x: any) => x.title)).toEqual(['Post 1', 'Post 0']); expect(p2.body.nextCursor).toBeNull();
    expect((await api().put(`/v1/community/posts/${ids[0]}/like`).set(b.auth)).body.likeCount).toBe(1);
    expect((await api().put(`/v1/community/posts/${ids[0]}/like`).set(b.auth)).body.likeCount).toBe(1);
    expect((await api().get(`/v1/community/posts/${ids[0]}`).set(b.auth)).body.post.liked).toBe(true);
    expect((await api().delete(`/v1/community/posts/${ids[0]}/like`).set(b.auth)).body.likeCount).toBe(0);
    const c = await api().post(`/v1/community/posts/${ids[0]}/comments`).set(b.auth).send({ body: 'nice' });
    expect(c.status).toBe(201);
    expect((await api().get(`/v1/community/posts/${ids[0]}`)).body.post.commentCount).toBe(1);
    expect(await Notification.countDocuments({ user: a.id, type: 'community' })).toBeGreaterThanOrEqual(1);
    expect((await api().delete(`/v1/community/posts/${ids[0]}`).set(b.auth)).status).toBe(403);
    expect((await api().delete(`/v1/community/comments/${c.body.comment.id}`).set(a.auth)).status).toBe(403);
    expect((await api().delete(`/v1/community/posts/${ids[0]}`).set(a.auth)).status).toBe(200);
    expect((await api().get('/v1/community/posts?q=post 3')).body.items).toHaveLength(1);
    expect((await api().post('/v1/community/posts').send({ title: 'x', body: 'y' })).status).toBe(401);
  });
  it('writeups: validated submit, filters, markdown stored raw, bookmark, related, owner-only edit', async () => {
    const a = await signup(); const b = await signup();
    const w = { title: 'Heap grooming walkthrough', ctfName: 'picoCTF 2026', category: 'pwn', difficulty: 'advanced', body: '# Solve\n```python\nprint(1)\n```\nSome long enough body here', tags: ['heap'], externalUrl: 'https://example.com/me' };
    expect((await api().post('/v1/writeups').set(a.auth).send({ ...w, category: 'nope' })).status).toBe(400);
    expect((await api().post('/v1/writeups').set(a.auth).send({ ...w, externalUrl: 'javascript:alert(1)' })).status).toBe(400);
    const r = await api().post('/v1/writeups').set(a.auth).send(w);
    expect(r.status).toBe(201);
    await api().post('/v1/writeups').set(a.auth).send({ ...w, title: 'Another pwn note', difficulty: 'beginner', tags: ['rop'] });
    expect((await api().get('/v1/writeups?category=pwn&difficulty=advanced')).body.items).toHaveLength(1);
    expect((await api().get('/v1/writeups?ctf=pico')).body.items).toHaveLength(2);
    expect((await api().get('/v1/writeups?q=heap')).body.items).toHaveLength(1);
    const list = (await api().get('/v1/writeups')).body.items[0]; expect(list.body).toBeUndefined(); expect(list.excerpt).toBeTruthy();
    const detail = await api().get(`/v1/writeups/${r.body.writeup.id}`).set(b.auth);
    expect(detail.body.writeup.body).toContain('```python'); expect(detail.body.related).toHaveLength(1);
    await api().put(`/v1/writeups/${r.body.writeup.id}/bookmark`).set(b.auth);
    expect((await api().get('/v1/me/bookmarks/writeups').set(b.auth)).body.items).toHaveLength(1);
    expect((await api().patch(`/v1/writeups/${r.body.writeup.id}`).set(b.auth).send({ title: 'hijack!!' })).status).toBe(403);
    expect((await api().patch(`/v1/writeups/${r.body.writeup.id}`).set(a.auth).send({ title: 'Updated title' })).status).toBe(200);
    expect((await api().get('/v1/writeups?sort=top')).status).toBe(200);
  });
  it('report → moderator hides content; duplicate reports are idempotent; regular users cannot moderate', async () => {
    const a = await signup(); const rep = await signup(); const m = await signup(); await makeRole(m.id, 'moderator');
    const p = (await api().post('/v1/community/posts').set(a.auth).send({ title: 'Buy cheap stuff', body: 'spam spam spam' })).body.post;
    await api().post('/v1/reports').set(rep.auth).send({ targetType: 'post', targetId: p.id, reason: 'spam' });
    expect((await api().post('/v1/reports').set(rep.auth).send({ targetType: 'post', targetId: p.id, reason: 'spam' })).status).toBe(201);
    expect(await Report.countDocuments()).toBe(1);
    const q = (await api().get('/v1/admin/reports').set(m.auth)).body.items;
    expect(q).toHaveLength(1); expect(q[0].target.title).toBe('Buy cheap stuff');
    expect((await api().post(`/v1/admin/reports/${q[0].id}/resolve`).set(rep.auth).send({ action: 'hide' })).status).toBe(403);
    expect((await api().post(`/v1/admin/reports/${q[0].id}/resolve`).set(m.auth).send({ action: 'hide' })).status).toBe(200);
    expect((await CommunityPost.findById(p.id))!.status).toBe('hidden');
    expect((await api().get(`/v1/community/posts/${p.id}`)).status).toBe(404);
    expect((await api().get('/v1/community/posts')).body.items).toHaveLength(0);
  });
  it('global search spans events, teams, writeups and posts', async () => {
    const a = await signup();
    await api().post('/v1/teams').set(a.auth).send({ name: 'Quantum Foxes' });
    await api().post('/v1/community/posts').set(a.auth).send({ title: 'Quantum crypto talk', body: 'about lattices' });
    const r = (await api().get('/v1/search?q=quantum').set(a.auth)).body;
    expect(r.teams).toHaveLength(1); expect(r.posts).toHaveLength(1); expect(r.events).toHaveLength(0);
    expect((await api().get('/v1/search?q=a')).status).toBe(400);
  });
});

describe('profiles, preferences, devices, rate limiting', () => {
  it('updates profile with validation; username uniqueness; public profile respects privacy and exposes provenance', async () => {
    const a = await signup(); const b = await signup();
    const ok = await api().patch('/v1/me').set(a.auth).send({ bio: 'hi', country: 'in', categories: ['web', 'osint'], interests: ['bug bounty'], organization: 'NIT' });
    expect(ok.body.user.country).toBe('IN');
    expect((await api().patch('/v1/me').set(a.auth).send({ categories: ['hacking'] })).status).toBe(400);
    expect((await api().patch('/v1/me').set(a.auth).send({ role: 'admin' })).status).toBe(400);
    expect((await api().patch('/v1/me').set(a.auth).send({ avatarUrl: 'http://x.com/a.png' })).status).toBe(400);
    expect((await api().patch('/v1/me').set(a.auth).send({ username: await nameOf(b.id) })).status).toBe(409);
    const name = await nameOf(a.id);
    const pub = await api().get(`/v1/users/${name}`);
    expect(pub.status).toBe(200); expect(pub.body.profile.email).toBeUndefined(); expect(pub.body.provenance.stats).toBe('system-verified'); expect(pub.body.provenance.bio).toBe('user-reported');
    await api().patch('/v1/me').set(a.auth).send({ publicProfile: false });
    expect((await api().get(`/v1/users/${name}`)).status).toBe(404);
    expect((await api().get(`/v1/users/${name}`).set(a.auth)).status).toBe(200);
  });
  it('registers and removes push device tokens; rejects non-Expo tokens', async () => {
    const a = await signup();
    expect((await api().put('/v1/me/devices').set(a.auth).send({ token: 'not-a-token-at-all', platform: 'android' })).status).toBe(400);
    expect((await api().put('/v1/me/devices').set(a.auth).send({ token: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]', platform: 'ios' })).status).toBe(200);
    expect((await api().delete('/v1/me/devices').set(a.auth).send({ token: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' })).status).toBe(200);
  });
  it('rate limits repeated login attempts', async () => {
    process.env.TEST_RATE_LIMIT = '1';
    try {
      const codes: number[] = [];
      for (let i = 0; i < 25; i++) codes.push((await api().post('/v1/auth/login').send({ email: 'x@example.com', password: 'wrong-password' })).status);
      expect(codes).toContain(429);
    } finally { delete process.env.TEST_RATE_LIMIT; }
  });
});
