import { Router } from 'express';
import { z } from 'zod';
import { CommunityPost, Comment, Writeup, Reaction, Report, Bookmark, CtfEvent, Team } from '../db/models/index.js';
import { ah, parse, objectId, escapeRegex, oid, encodeCursor, decodeCursor } from '../lib/http.js';
import { notFound, forbidden, badRequest } from '../lib/errors.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/security.js';
import { CATEGORIES, DIFFICULTIES } from '../db/constants.js';
import { recordActivity } from '../services/progress.js';
import { notifyUser } from '../services/notify.js';
import { serializeEvent } from '../lib/serialize.js';

export const community = Router();
export const writeups = Router();
export const reports = Router();
export const search = Router();

const author = (a: any) => (a?.username ? { id: String(a._id), username: a.username, avatarUrl: a.avatarUrl ?? null } : null);
const tags = z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9_\-+.]{1,24}$/)).max(6).default([]);
const MODEL = { post: CommunityPost, writeup: Writeup } as const;
type TT = keyof typeof MODEL;

async function liked(userId: string | undefined, type: TT, ids: unknown[]) {
  if (!userId || !ids.length) return new Set<string>();
  const rs = await Reaction.find({ user: userId, targetType: type, targetId: { $in: ids as string[] } } as Record<string, unknown>, { targetId: 1 }).lean();
  return new Set(rs.map((r) => String(r.targetId)));
}
type Cursor = { t: number; id: string };
function cursorFilter(c: Cursor | null) { return c ? { $or: [{ createdAt: { $lt: new Date(c.t) } }, { createdAt: new Date(c.t), _id: { $lt: oid(c.id) } }] } : {}; }
const pageOut = (rows: any[], limit: number) => { const page = rows.slice(0, limit); const last = page[page.length - 1]; return { page, nextCursor: rows.length > limit && last ? encodeCursor({ t: +last.createdAt, id: String(last._id) }) : null }; };

// ---------- posts ----------
const serPost = (p: any, likedSet: Set<string>) => ({ id: String(p._id), kind: p.kind, title: p.title, body: p.body, tags: p.tags, likeCount: p.likeCount, commentCount: p.commentCount, liked: likedSet.has(String(p._id)), author: author(p.author), createdAt: p.createdAt });

community.post('/posts', requireAuth, writeLimiter, ah(async (req, res) => {
  const b = parse(z.object({ title: z.string().trim().min(3).max(140), body: z.string().trim().min(3).max(5000), tags, kind: z.enum(['discussion', 'question']).default('discussion') }).strict(), req.body);
  const p = await CommunityPost.create({ ...b, author: req.user!.id });
  await recordActivity(req.user!.id, 'post', p._id);
  res.status(201).json({ post: serPost({ ...p.toObject(), author: { _id: req.user!.id, username: req.user!.username } }, new Set()) });
}));
community.get('/posts', optionalAuth, ah(async (req, res) => {
  const q = parse(z.object({ q: z.string().trim().max(80).optional(), kind: z.enum(['discussion', 'question', 'announcement']).optional(), tag: z.string().trim().toLowerCase().max(24).optional(), authorId: objectId.optional(), limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().max(200).optional() }).strict(), req.query);
  const f: Record<string, unknown> = { status: 'visible', ...cursorFilter(decodeCursor<Cursor>(q.cursor)) };
  if (q.kind) f.kind = q.kind; if (q.tag) f.tags = q.tag; if (q.authorId) f.author = q.authorId;
  if (q.q) f.$and = [{ $or: [{ title: { $regex: escapeRegex(q.q), $options: 'i' } }, { body: { $regex: escapeRegex(q.q), $options: 'i' } }, { tags: q.q.toLowerCase() }] }];
  const rows = await CommunityPost.find(f).sort({ createdAt: -1, _id: -1 }).limit(q.limit + 1).populate('author', 'username avatarUrl').lean();
  const { page, nextCursor } = pageOut(rows, q.limit);
  const ls = await liked(req.user?.id, 'post', page.map((p) => p._id));
  res.json({ items: page.map((p) => serPost(p, ls)), nextCursor });
}));
community.get('/posts/:id', optionalAuth, ah(async (req, res) => {
  const p = await CommunityPost.findOne({ _id: parse(objectId, req.params.id), status: 'visible' }).populate('author', 'username avatarUrl').lean();
  if (!p) throw notFound('Post not found');
  res.json({ post: serPost(p, await liked(req.user?.id, 'post', [p._id])) });
}));
community.delete('/posts/:id', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const p = await CommunityPost.findById(id);
  if (!p) throw notFound();
  if (String(p.author) !== req.user!.id && req.user!.role === 'user') throw forbidden();
  await Promise.all([CommunityPost.deleteOne({ _id: id }), Comment.deleteMany({ targetType: 'post', targetId: id }), Reaction.deleteMany({ targetType: 'post', targetId: id })]);
  res.json({ ok: true });
}));

// ---------- likes & comments (shared by posts and writeups) ----------
function mountSocial(router: Router, base: string, type: TT) {
  const M = MODEL[type] as typeof CommunityPost;
  router.put(`${base}/:id/like`, requireAuth, writeLimiter, ah(async (req, res) => {
    const id = parse(objectId, req.params.id);
    const t = await M.findOne({ _id: id, status: 'visible' }, { author: 1, title: 1 }).lean();
    if (!t) throw notFound();
    const r = await Reaction.updateOne({ user: req.user!.id, targetType: type, targetId: id }, { $setOnInsert: { user: req.user!.id, targetType: type, targetId: id } }, { upsert: true });
    if (r.upsertedCount) {
      await M.updateOne({ _id: id }, { $inc: { likeCount: 1 } });
      if (String(t.author) !== req.user!.id) await notifyUser(t.author, 'community', 'New like', `${req.user!.username} liked "${t.title}"`, { type, id: String(id) });
    }
    res.json({ liked: true, likeCount: (await M.findById(id, { likeCount: 1 }).lean())?.likeCount ?? 0 });
  }));
  router.delete(`${base}/:id/like`, requireAuth, ah(async (req, res) => {
    const id = parse(objectId, req.params.id);
    const r = await Reaction.deleteOne({ user: req.user!.id, targetType: type, targetId: id });
    if (r.deletedCount) await M.updateOne({ _id: id, likeCount: { $gt: 0 } }, { $inc: { likeCount: -1 } });
    res.json({ liked: false, likeCount: (await M.findById(id, { likeCount: 1 }).lean())?.likeCount ?? 0 });
  }));
  router.get(`${base}/:id/comments`, ah(async (req, res) => {
    const id = parse(objectId, req.params.id);
    const limit = Math.min(50, Number(req.query.limit) || 30);
    const c = decodeCursor<Cursor>(typeof req.query.cursor === 'string' ? req.query.cursor : undefined);
    const rows = await Comment.find({ targetType: type, targetId: id, status: 'visible', ...(c ? { $or: [{ createdAt: { $gt: new Date(c.t) } }, { createdAt: new Date(c.t), _id: { $gt: oid(c.id) } }] } : {}) }).sort({ createdAt: 1, _id: 1 }).limit(limit + 1).populate('author', 'username avatarUrl').lean();
    const page = rows.slice(0, limit); const last = page[page.length - 1];
    res.json({ items: page.map((m) => ({ id: String(m._id), body: m.body, author: author(m.author), createdAt: (m as any).createdAt })), nextCursor: rows.length > limit && last ? encodeCursor({ t: +(last as any).createdAt, id: String(last._id) }) : null });
  }));
  router.post(`${base}/:id/comments`, requireAuth, writeLimiter, ah(async (req, res) => {
    const id = parse(objectId, req.params.id);
    const { body } = parse(z.object({ body: z.string().trim().min(1).max(1500) }).strict(), req.body);
    const t = await M.findOne({ _id: id, status: 'visible' }, { author: 1, title: 1 }).lean();
    if (!t) throw notFound();
    const c = await Comment.create({ targetType: type, targetId: id, author: req.user!.id, body });
    await M.updateOne({ _id: id }, { $inc: { commentCount: 1 } });
    await recordActivity(req.user!.id, 'comment', c._id);
    if (String(t.author) !== req.user!.id) await notifyUser(t.author, 'community', 'New comment', `${req.user!.username} commented on "${t.title}"`, { type, id: String(id) });
    res.status(201).json({ comment: { id: String(c._id), body: c.body, author: { id: req.user!.id, username: req.user!.username, avatarUrl: null }, createdAt: (c as any).createdAt } });
  }));
}
mountSocial(community, '/posts', 'post');
mountSocial(writeups, '', 'writeup');
community.delete('/comments/:id', requireAuth, ah(async (req, res) => {
  const c = await Comment.findById(parse(objectId, req.params.id));
  if (!c) throw notFound();
  if (String(c.author) !== req.user!.id && req.user!.role === 'user') throw forbidden();
  await Comment.deleteOne({ _id: c._id });
  await (MODEL[c.targetType as TT] as typeof CommunityPost).updateOne({ _id: c.targetId, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } });
  res.json({ ok: true });
}));

// ---------- writeups ----------
const wBody = z.object({
  title: z.string().trim().min(4).max(140), ctfName: z.string().trim().min(2).max(120), eventId: objectId.nullable().default(null),
  challenge: z.string().trim().max(120).nullable().default(null), category: z.enum(CATEGORIES), difficulty: z.enum(DIFFICULTIES),
  body: z.string().trim().min(20).max(40000),
  externalUrl: z.string().url().max(500).refine((u) => /^https?:\/\//.test(u), 'Must be http(s)').nullable().default(null), tags: tags.default([]),
}).strict();
const serW = (w: any, likedSet: Set<string>, full = false, marked = false) => ({ id: String(w._id), title: w.title, ctfName: w.ctfName, eventId: w.event ? String(w.event) : null, challenge: w.challenge, category: w.category, difficulty: w.difficulty, tags: w.tags, externalUrl: w.externalUrl, likeCount: w.likeCount, commentCount: w.commentCount, liked: likedSet.has(String(w._id)), bookmarked: marked, author: author(w.author), createdAt: w.createdAt, updatedAt: w.updatedAt, ...(full ? { body: w.body } : { excerpt: typeof w.body === 'string' ? w.body.replace(/[#*`>\[\]]/g, '').slice(0, 160) : undefined }) });

writeups.post('/', requireAuth, writeLimiter, ah(async (req, res) => {
  const b = parse(wBody, req.body);
  if (b.eventId && !(await CtfEvent.exists({ _id: b.eventId }))) throw badRequest('Unknown event');
  const w = await Writeup.create({ ...b, event: b.eventId, author: req.user!.id });
  await recordActivity(req.user!.id, 'writeup', w._id);
  res.status(201).json({ writeup: serW({ ...w.toObject(), author: { _id: req.user!.id, username: req.user!.username } }, new Set(), true) });
}));
writeups.get('/', optionalAuth, ah(async (req, res) => {
  const q = parse(z.object({ q: z.string().trim().max(80).optional(), ctf: z.string().trim().max(120).optional(), category: z.enum(CATEGORIES).optional(), difficulty: z.enum(DIFFICULTIES).optional(), eventId: objectId.optional(), authorId: objectId.optional(), sort: z.enum(['new', 'top']).default('new'), limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().max(200).optional() }).strict(), req.query);
  const and: object[] = [{ status: 'visible' }];
  if (q.category) and.push({ category: q.category }); if (q.difficulty) and.push({ difficulty: q.difficulty }); if (q.eventId) and.push({ event: q.eventId }); if (q.authorId) and.push({ author: q.authorId });
  if (q.ctf) and.push({ ctfName: { $regex: escapeRegex(q.ctf), $options: 'i' } });
  if (q.q) { const rx = { $regex: escapeRegex(q.q), $options: 'i' }; and.push({ $or: [{ title: rx }, { ctfName: rx }, { challenge: rx }, { tags: q.q.toLowerCase() }] }); }
  let rows; let nextCursor: string | null = null;
  if (q.sort === 'top') {
    const skip = Number(q.cursor) || 0;
    rows = await Writeup.find({ $and: and }, { body: 1, title: 1, ctfName: 1, event: 1, challenge: 1, category: 1, difficulty: 1, tags: 1, externalUrl: 1, likeCount: 1, commentCount: 1, author: 1, createdAt: 1 }).sort({ likeCount: -1, createdAt: -1, _id: 1 }).skip(skip).limit(q.limit + 1).populate('author', 'username avatarUrl').lean();
    if (rows.length > q.limit) nextCursor = String(skip + q.limit); rows = rows.slice(0, q.limit);
  } else {
    and.push(cursorFilter(decodeCursor<Cursor>(q.cursor)));
    const r = await Writeup.find({ $and: and }).sort({ createdAt: -1, _id: -1 }).limit(q.limit + 1).populate('author', 'username avatarUrl').lean();
    const p = pageOut(r, q.limit); rows = p.page; nextCursor = p.nextCursor;
  }
  const ls = await liked(req.user?.id, 'writeup', rows.map((w) => w._id));
  res.json({ items: rows.map((w) => serW(w, ls)), nextCursor });
}));
writeups.get('/:id', optionalAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const w = await Writeup.findOne({ _id: id, status: 'visible' }).populate('author', 'username avatarUrl').lean();
  if (!w) throw notFound('Writeup not found');
  const [ls, bm, related] = await Promise.all([
    liked(req.user?.id, 'writeup', [w._id]),
    req.user ? Bookmark.exists({ user: req.user.id, targetType: 'writeup', targetId: id }) : null,
    Writeup.find({ _id: { $ne: id }, status: 'visible', $or: [{ category: w.category }, { ctfName: w.ctfName }] }, { title: 1, ctfName: 1, category: 1, difficulty: 1, likeCount: 1 }).sort({ likeCount: -1 }).limit(4).lean(),
  ]);
  res.json({ writeup: serW(w, ls, true, !!bm), related: related.map((r) => ({ id: String(r._id), title: r.title, ctfName: r.ctfName, category: r.category, difficulty: r.difficulty })) });
}));
writeups.patch('/:id', requireAuth, writeLimiter, ah(async (req, res) => {
  const w = await Writeup.findById(parse(objectId, req.params.id));
  if (!w) throw notFound();
  if (String(w.author) !== req.user!.id) throw forbidden();
  const b = parse(wBody.partial().strict(), req.body);
  const { eventId, ...rest } = b; Object.assign(w, rest); if (eventId !== undefined) w.event = eventId ? oid(eventId) : null;
  await w.save();
  res.json({ ok: true });
}));
writeups.delete('/:id', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const w = await Writeup.findById(id);
  if (!w) throw notFound();
  if (String(w.author) !== req.user!.id && req.user!.role === 'user') throw forbidden();
  await Promise.all([Writeup.deleteOne({ _id: id }), Comment.deleteMany({ targetType: 'writeup', targetId: id }), Reaction.deleteMany({ targetType: 'writeup', targetId: id }), Bookmark.deleteMany({ targetType: 'writeup', targetId: id })]);
  res.json({ ok: true });
}));
writeups.put('/:id/bookmark', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  if (!(await Writeup.exists({ _id: id, status: 'visible' }))) throw notFound();
  await Bookmark.updateOne({ user: req.user!.id, targetType: 'writeup', targetId: id }, { $setOnInsert: { user: req.user!.id, targetType: 'writeup', targetId: id } }, { upsert: true });
  await recordActivity(req.user!.id, 'learning', id);
  res.json({ bookmarked: true });
}));
writeups.delete('/:id/bookmark', requireAuth, ah(async (req, res) => { await Bookmark.deleteOne({ user: req.user!.id, targetType: 'writeup', targetId: parse(objectId, req.params.id) }); res.json({ bookmarked: false }); }));

// ---------- reports ----------
reports.post('/', requireAuth, writeLimiter, ah(async (req, res) => {
  const b = parse(z.object({ targetType: z.enum(['post', 'comment', 'writeup', 'recruitment', 'user', 'team']), targetId: objectId, reason: z.enum(['spam', 'abuse', 'copyright', 'illegal', 'other']), details: z.string().trim().max(500).default('') }).strict(), req.body);
  try { await Report.create({ reporter: req.user!.id, ...b }); } catch (e) { if ((e as { code?: number }).code !== 11000) throw e; }
  res.status(201).json({ ok: true });
}));

// ---------- global search ----------
search.get('/', optionalAuth, ah(async (req, res) => {
  const q = parse(z.string().trim().min(2).max(60), req.query.q);
  const rx = { $regex: escapeRegex(q), $options: 'i' };
  const [evs, tms, wus, posts] = await Promise.all([
    CtfEvent.find({ $or: [{ title: rx }, { 'organizers.name': rx }] }).sort({ start: -1 }).limit(5).lean(),
    Team.find({ $or: [{ name: rx }, { organization: rx }] }).limit(5).lean(),
    Writeup.find({ status: 'visible', $or: [{ title: rx }, { ctfName: rx }, { tags: q.toLowerCase() }] }, { body: 0 }).sort({ createdAt: -1 }).limit(5).populate('author', 'username avatarUrl').lean(),
    CommunityPost.find({ status: 'visible', $or: [{ title: rx }, { body: rx }, { tags: q.toLowerCase() }] }).sort({ createdAt: -1 }).limit(5).populate('author', 'username avatarUrl').lean(),
  ]);
  res.json({
    events: evs.map((e) => serializeEvent(e)),
    teams: tms.map((t) => ({ id: String(t._id), name: t.name, memberCount: t.memberCount, categories: t.categories })),
    writeups: wus.map((w) => serW(w, new Set())),
    posts: posts.map((p) => serPost(p, new Set())),
  });
}));
