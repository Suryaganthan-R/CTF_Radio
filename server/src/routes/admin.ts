import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { User, SyncRun, ErrorLog, AuditLog, Report, CommunityPost, Comment, Writeup, RecruitmentPost, Team, Announcement, DeviceToken, CtfEvent, RefreshToken } from '../db/models/index.js';
import { ah, parse, objectId, escapeRegex } from '../lib/http.js';
import { notFound, badRequest, forbidden } from '../lib/errors.js';
import { requireAuth, requireAdmin, requireMod } from '../middleware/auth.js';
import { runSync, syncStatus } from '../services/ctftime/sync.js';
import { audit } from '../services/auth.js';
import { notifyUser } from '../services/notify.js';
import { resetFreshnessCache } from '../services/events.js';

export const admin = Router();
admin.use(requireAuth);

// ----- moderation (moderators + admins) -----
admin.get('/reports', requireMod, ah(async (req, res) => {
  const status = parse(z.enum(['open', 'actioned', 'dismissed']).default('open'), req.query.status);
  const rows = await Report.find({ status }).sort({ createdAt: -1 }).limit(100).populate('reporter', 'username').lean();
  const loaders: Record<string, (id: unknown) => Promise<unknown>> = {
    post: (id) => CommunityPost.findById(id, { title: 1, body: 1, status: 1, author: 1 }).populate('author', 'username').lean(),
    comment: (id) => Comment.findById(id, { body: 1, status: 1, author: 1 }).populate('author', 'username').lean(),
    writeup: (id) => Writeup.findById(id, { title: 1, status: 1, author: 1 }).populate('author', 'username').lean(),
    recruitment: (id) => RecruitmentPost.findById(id, { title: 1, body: 1, status: 1 }).lean(),
    user: (id) => User.findById(id, { username: 1, status: 1 }).lean(),
    team: (id) => Team.findById(id, { name: 1, description: 1 }).lean(),
  };
  const items = await Promise.all(rows.map(async (r) => ({ id: String(r._id), targetType: r.targetType, targetId: String(r.targetId), reason: r.reason, details: r.details, status: r.status, reporter: (r.reporter as any)?.username ?? null, createdAt: (r as any).createdAt, target: await loaders[r.targetType]!(r.targetId) })));
  res.json({ items });
}));
admin.post('/reports/:id/resolve', requireMod, ah(async (req, res) => {
  const { action } = parse(z.object({ action: z.enum(['hide', 'dismiss']) }).strict(), req.body);
  const r = await Report.findById(parse(objectId, req.params.id));
  if (!r) throw notFound();
  if (action === 'hide') {
    const t = r.targetType;
    if (t === 'post') await CommunityPost.updateOne({ _id: r.targetId }, { status: 'hidden' });
    else if (t === 'comment') await Comment.updateOne({ _id: r.targetId }, { status: 'hidden' });
    else if (t === 'writeup') await Writeup.updateOne({ _id: r.targetId }, { status: 'hidden' });
    else if (t === 'recruitment') await RecruitmentPost.updateOne({ _id: r.targetId }, { status: 'closed' });
    else throw badRequest('Users and teams are handled from the Users screen (admins only)');
  }
  await Report.updateMany({ targetType: r.targetType, targetId: r.targetId, status: 'open' }, { status: action === 'hide' ? 'actioned' : 'dismissed', resolvedBy: req.user!.id });
  await audit(req.user!.id, `moderation.${action}`, { type: r.targetType, id: String(r.targetId) }, { reason: r.reason }, req.ip);
  res.json({ ok: true });
}));

// ----- admin only -----
admin.use(requireAdmin);

admin.get('/health', ah(async (_req, res) => {
  const t0 = Date.now();
  const db = mongoose.connection.db!;
  const [ping, sync, runs, errors24h, status, counts, hello, stats] = await Promise.all([
    db.admin().ping().then(() => true).catch(() => false),
    syncStatus(),
    SyncRun.find().sort({ startedAt: -1 }).limit(5).lean(),
    ErrorLog.countDocuments({ at: { $gte: new Date(Date.now() - 86_400_000) } }),
    Promise.resolve(mongoose.connection.readyState),
    Promise.all([User.estimatedDocumentCount(), CtfEvent.estimatedDocumentCount(), DeviceToken.estimatedDocumentCount(), Report.countDocuments({ status: 'open' })]),
    db.admin().command({ hello: 1 }).catch(() => null),
    db.stats().catch(() => null),
  ]);
  res.json({
    api: { uptimeSec: Math.round(process.uptime()), rssMb: Math.round(process.memoryUsage().rss / 1048576), node: process.version },
    database: { ok: ping, pingMs: Date.now() - t0, readyState: status, replicaSet: hello?.setName ?? null, primary: hello?.isWritablePrimary ?? null, dataSizeMb: stats ? Math.round(stats.dataSize / 1048576 * 10) / 10 : null, collections: stats?.collections ?? null },
    sync: { ...sync, recentRuns: runs.map((r) => ({ id: String(r._id), kind: r.kind, ok: r.ok, startedAt: r.startedAt, finishedAt: r.finishedAt, fetched: r.fetched, inserted: r.inserted, updated: r.updated, invalid: r.invalid, error: r.error })) },
    totals: { users: counts[0], events: counts[1], deviceTokens: counts[2], openReports: counts[3] },
    errorsLast24h: errors24h,
  });
}));
admin.get('/sync/runs', ah(async (req, res) => {
  const onlyFailed = req.query.failed === 'true';
  const rows = await SyncRun.find(onlyFailed ? { ok: false } : {}).sort({ startedAt: -1 }).limit(50).lean();
  res.json({ items: rows.map((r) => ({ id: String(r._id), kind: r.kind, ok: r.ok, startedAt: r.startedAt, finishedAt: r.finishedAt, fetched: r.fetched, inserted: r.inserted, updated: r.updated, unchanged: r.unchanged, invalid: r.invalid, attempts: r.attempts, error: r.error })) });
}));
admin.post('/sync/run', ah(async (req, res) => {
  const r = await runSync('manual');
  resetFreshnessCache();
  await audit(req.user!.id, 'admin.sync_run', undefined, { ok: r.ok }, req.ip);
  res.status(r.ok ? 200 : 502).json(r);
}));
admin.get('/users', ah(async (req, res) => {
  const q = parse(z.object({ q: z.string().trim().max(60).optional(), limit: z.coerce.number().int().min(1).max(50).default(25), cursor: z.coerce.number().int().min(0).default(0) }).strict(), req.query);
  const f = q.q ? { $or: [{ usernameLower: { $regex: escapeRegex(q.q.toLowerCase()) } }, { email: { $regex: escapeRegex(q.q.toLowerCase()) } }] } : {};
  const rows = await User.find(f, { email: 1, username: 1, role: 1, status: 1, createdAt: 1, lastLoginAt: 1 }).sort({ createdAt: -1 }).skip(q.cursor).limit(q.limit + 1).lean();
  res.json({ items: rows.slice(0, q.limit).map((u) => ({ id: String(u._id), email: u.email, username: u.username, role: u.role, status: u.status, createdAt: (u as any).createdAt, lastLoginAt: u.lastLoginAt })), nextCursor: rows.length > q.limit ? String(q.cursor + q.limit) : null });
}));
admin.patch('/users/:id', ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const b = parse(z.object({ role: z.enum(['user', 'moderator', 'admin']).optional(), status: z.enum(['active', 'suspended']).optional() }).strict(), req.body);
  if (id === req.user!.id) throw forbidden('You cannot change your own role or status');
  const u = await User.findById(id);
  if (!u) throw notFound();
  Object.assign(u, b); await u.save();
  if (b.status === 'suspended') await RefreshToken.updateMany({ user: id, revokedAt: null }, { revokedAt: new Date() });
  await audit(req.user!.id, 'admin.user_update', { type: 'user', id }, b, req.ip);
  res.json({ ok: true });
}));
admin.get('/errors', ah(async (_req, res) => {
  const rows = await ErrorLog.find().sort({ at: -1 }).limit(100).lean();
  res.json({ items: rows.map((e) => ({ id: String(e._id), at: e.at, method: e.method, path: e.path, status: e.status, code: e.code, message: e.message, requestId: e.requestId })) });
}));
admin.get('/audit', ah(async (_req, res) => {
  const rows = await AuditLog.find().sort({ at: -1 }).limit(100).populate('actor', 'username').lean();
  res.json({ items: rows.map((a) => ({ id: String(a._id), at: a.at, actor: (a.actor as any)?.username ?? null, action: a.action, targetType: a.targetType, targetId: a.targetId })) });
}));

const annBody = z.object({ title: z.string().trim().min(3).max(120), body: z.string().trim().min(3).max(600), push: z.boolean().default(false) }).strict();
admin.get('/announcements', ah(async (_req, res) => {
  const rows = await Announcement.find().sort({ createdAt: -1 }).limit(50).lean();
  res.json({ items: rows.map((a) => ({ id: String(a._id), title: a.title, body: a.body, active: a.active, pushedAt: a.pushedAt, createdAt: (a as any).createdAt })) });
}));
admin.post('/announcements', ah(async (req, res) => {
  const b = parse(annBody, req.body);
  const a = await Announcement.create({ title: b.title, body: b.body, createdBy: req.user!.id, pushedAt: b.push ? new Date() : null });
  await audit(req.user!.id, 'admin.announcement_create', { type: 'announcement', id: String(a._id) }, { push: b.push }, req.ip);
  let delivered = 0;
  if (b.push) {
    const users = await User.find({ status: 'active', 'notificationPrefs.announcements': { $ne: false } }, { _id: 1 }).lean();
    for (let i = 0; i < users.length; i += 20) {
      const rs = await Promise.all(users.slice(i, i + 20).map((u) => notifyUser(u._id, 'announcements', b.title, b.body, { announcementId: String(a._id) }).catch(() => null)));
      delivered += rs.filter(Boolean).length;
    }
  }
  res.status(201).json({ id: String(a._id), delivered });
}));
admin.patch('/announcements/:id', ah(async (req, res) => {
  const { active } = parse(z.object({ active: z.boolean() }).strict(), req.body);
  await Announcement.updateOne({ _id: parse(objectId, req.params.id) }, { active });
  res.json({ ok: true });
}));
admin.delete('/announcements/:id', ah(async (req, res) => { await Announcement.deleteOne({ _id: parse(objectId, req.params.id) }); res.json({ ok: true }); }));
