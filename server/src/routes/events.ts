import { Router } from 'express';
import { z } from 'zod';
import { Types } from 'mongoose';
import { CtfEvent, Bookmark, Reminder, Participation } from '../db/models/index.js';
import { ah, parse, objectId, escapeRegex } from '../lib/http.js';
import { notFound, badRequest } from '../lib/errors.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/security.js';
import { serializeEvent } from '../lib/serialize.js';
import { freshness, userFlags, conflictsFor, recommend } from '../services/events.js';
import { recordActivity } from '../services/progress.js';

export const events = Router();

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');
const listQuery = z.object({
  status: z.enum(['upcoming', 'live', 'completed', 'all']).default('upcoming'),
  range: z.enum(['week', 'month']).optional(),
  q: z.string().trim().max(80).optional(),
  onsite: bool.optional(),
  format: z.string().trim().max(40).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  minWeight: z.coerce.number().min(0).max(1000).optional(),
  maxWeight: z.coerce.number().min(0).max(1000).optional(),
  rated: bool.optional(),
  sort: z.enum(['start', '-start', 'weight']).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.coerce.number().int().min(0).max(100000).default(0),
}).strict();

events.get('/', optionalAuth, ah(async (req, res) => {
  const q = parse(listQuery, req.query);
  const now = new Date();
  const f: Record<string, unknown>[] = [];
  let defaultSort: Record<string, 1 | -1> = { start: 1, _id: 1 };
  if (q.status === 'upcoming') f.push({ start: { $gt: now } });
  else if (q.status === 'live') { f.push({ start: { $lte: now }, finish: { $gte: now } }); defaultSort = { finish: 1, _id: 1 }; }
  else if (q.status === 'completed') { f.push({ finish: { $lt: now } }); defaultSort = { start: -1, _id: 1 }; }
  if (q.range === 'week') f.push({ finish: { $gte: now }, start: { $lte: new Date(+now + 7 * 86_400_000) } });
  if (q.range === 'month') f.push({ finish: { $gte: now }, start: { $lt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)) } });
  if (q.from) f.push({ finish: { $gte: q.from } });
  if (q.to) f.push({ start: { $lte: q.to } });
  if (q.onsite !== undefined) f.push({ onsite: q.onsite });
  if (q.format) f.push({ format: { $regex: `^${escapeRegex(q.format)}$`, $options: 'i' } });
  if (q.minWeight !== undefined || q.maxWeight !== undefined) f.push({ weight: { ...(q.minWeight !== undefined ? { $gte: q.minWeight } : {}), ...(q.maxWeight !== undefined ? { $lte: q.maxWeight } : {}), $ne: null } });
  if (q.rated !== undefined) f.push(q.rated ? { weight: { $ne: null } } : { weight: null });
  if (q.q) { const rx = { $regex: escapeRegex(q.q), $options: 'i' }; f.push({ $or: [{ title: rx }, { 'organizers.name': rx }] }); }
  const filter = f.length ? { $and: f } : {};
  const sort: Record<string, 1 | -1> = q.sort === 'weight' ? { weight: -1, start: 1, _id: 1 } : q.sort === 'start' ? { start: 1, _id: 1 } : q.sort === '-start' ? { start: -1, _id: 1 } : defaultSort;
  const [rows, total, fresh] = await Promise.all([
    CtfEvent.find(filter).sort(sort).skip(q.cursor).limit(q.limit + 1).lean(),
    CtfEvent.countDocuments(filter),
    freshness(),
  ]);
  const page = rows.slice(0, q.limit);
  const flags = await userFlags(req.user?.id, page.map((r) => r._id));
  res.json({ items: page.map((e) => serializeEvent(e, req.user ? flags.get(String(e._id)) ?? { bookmarked: false } : undefined)), total, nextCursor: rows.length > q.limit ? String(q.cursor + q.limit) : null, sync: fresh });
}));

events.get('/formats', ah(async (_req, res) => {
  const formats = (await CtfEvent.distinct('format')).filter((f): f is string => !!f).sort();
  res.json({ formats });
}));

events.get('/featured', optionalAuth, ah(async (req, res) => {
  const now = new Date();
  const [live, upcoming, fresh] = await Promise.all([
    CtfEvent.find({ start: { $lte: now }, finish: { $gte: now } }).sort({ weight: -1 }).limit(1).lean(),
    CtfEvent.find({ start: { $gt: now, $lte: new Date(+now + 21 * 86_400_000) } }).sort({ weight: -1, start: 1 }).limit(1).lean(),
    freshness(),
  ]);
  const pick = upcoming[0] ?? live[0] ?? (await CtfEvent.findOne({ start: { $gt: now } }).sort({ start: 1 }).lean());
  const flags = pick ? await userFlags(req.user?.id, [pick._id]) : new Map();
  res.json({ item: pick ? serializeEvent(pick, req.user ? flags.get(String(pick._id)) ?? { bookmarked: false } : undefined) : null, sync: fresh });
}));

events.get('/recommended', requireAuth, ah(async (req, res) => {
  const limit = Math.min(20, Number(req.query.limit) || 10);
  const [scored, fresh] = await Promise.all([recommend(req.user!.id, limit), freshness()]);
  const flags = await userFlags(req.user!.id, scored.map((s) => s.e._id));
  res.json({ items: scored.map((s) => ({ ...serializeEvent(s.e, flags.get(String(s.e._id)) ?? { bookmarked: false }), reason: s.reason })), sync: fresh });
}));

const calQuery = z.object({ from: z.coerce.date(), to: z.coerce.date(), savedOnly: bool.optional() }).strict();
events.get('/calendar', optionalAuth, ah(async (req, res) => {
  const q = parse(calQuery, req.query);
  if (+q.to - +q.from > 62 * 86_400_000 || q.to <= q.from) throw badRequest('Range must be between 0 and 62 days');
  let filter: Record<string, unknown> = { start: { $lt: q.to }, finish: { $gt: q.from } };
  if (q.savedOnly) {
    if (!req.user) throw badRequest('Sign in to view saved events');
    const marks = await Bookmark.find({ user: req.user.id, targetType: 'event' }, { targetId: 1 }).lean();
    filter = { ...filter, _id: { $in: marks.map((m) => m.targetId) } };
  }
  const [rows, fresh] = await Promise.all([CtfEvent.find(filter).sort({ start: 1 }).limit(500).lean(), freshness()]);
  const flags = await userFlags(req.user?.id, rows.map((r) => r._id));
  let conflicts: [string, string][] = [];
  if (req.user) {
    const mine = rows.filter((r) => flags.get(String(r._id))?.bookmarked || flags.get(String(r._id))?.participation);
    for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) if (+mine[i]!.start < +mine[j]!.finish && +mine[j]!.start < +mine[i]!.finish) conflicts.push([String(mine[i]!._id), String(mine[j]!._id)]);
  }
  res.json({ items: rows.map((e) => serializeEvent(e, req.user ? flags.get(String(e._id)) ?? { bookmarked: false } : undefined)), conflicts, sync: fresh });
}));

events.get('/:id', optionalAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const [e, fresh] = await Promise.all([CtfEvent.findById(id).lean(), freshness()]);
  if (!e) throw notFound('Event not found');
  const flags = await userFlags(req.user?.id, [e._id]);
  const conflicts = req.user ? await conflictsFor(req.user.id, e) : [];
  res.json({ item: serializeEvent(e, req.user ? flags.get(String(e._id)) ?? { bookmarked: false } : undefined), conflicts: conflicts.map((c) => ({ id: String(c._id), title: c.title, start: c.start, finish: c.finish })), sync: fresh });
}));

// ---- bookmarks, reminders, participation ----
events.post('/:id/bookmark', requireAuth, writeLimiter, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const e = await CtfEvent.findById(id, { start: 1, finish: 1 }).lean();
  if (!e) throw notFound('Event not found');
  const r = await Bookmark.updateOne({ user: req.user!.id, targetType: 'event', targetId: id }, { $setOnInsert: { user: req.user!.id, targetType: 'event', targetId: id } }, { upsert: true });
  if (r.upsertedCount) await recordActivity(req.user!.id, 'bookmark', id);
  const conflicts = await conflictsFor(req.user!.id, e);
  res.status(r.upsertedCount ? 201 : 200).json({ bookmarked: true, conflicts: conflicts.map((c) => ({ id: String(c._id), title: c.title })) });
}));
events.delete('/:id/bookmark', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  await Bookmark.deleteOne({ user: req.user!.id, targetType: 'event', targetId: id });
  res.json({ bookmarked: false });
}));

const remindersBody = z.object({ minutesBefore: z.array(z.number().int().min(1).max(20160)).max(5) }).strict();
events.put('/:id/reminders', requireAuth, writeLimiter, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const { minutesBefore } = parse(remindersBody, req.body);
  const e = await CtfEvent.findById(id, { start: 1, finish: 1 }).lean();
  if (!e) throw notFound('Event not found');
  if (+e.finish < Date.now()) throw badRequest('This event has already finished');
  const uniq = [...new Set(minutesBefore)];
  const ops = uniq.map((m) => ({ updateOne: { filter: { user: new Types.ObjectId(req.user!.id), event: e._id, minutesBefore: m }, update: { $set: { fireAt: new Date(+e.start - m * 60_000) }, $setOnInsert: { status: 'pending' as const } }, upsert: true } }));
  if (ops.length) await Reminder.bulkWrite(ops);
  await Reminder.deleteMany({ user: req.user!.id, event: e._id, status: 'pending', minutesBefore: { $nin: uniq } });
  // A reminder implies interest: keep the event in the user's saved list.
  if (uniq.length) await Bookmark.updateOne({ user: req.user!.id, targetType: 'event', targetId: id }, { $setOnInsert: { user: req.user!.id, targetType: 'event', targetId: id } }, { upsert: true });
  res.json({ reminders: uniq.sort((a, b) => a - b) });
}));

const partBody = z.object({ status: z.enum(['planning', 'participated']), teamName: z.string().trim().max(60).nullish(), placement: z.number().int().min(1).max(100000).nullish() }).strict();
events.put('/:id/participation', requireAuth, writeLimiter, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const b = parse(partBody, req.body);
  const e = await CtfEvent.findById(id, { start: 1 }).lean();
  if (!e) throw notFound('Event not found');
  if (b.status === 'participated' && +e.start > Date.now()) throw badRequest('You can only mark an event as participated after it has started');
  const r = await Participation.findOneAndUpdate({ user: req.user!.id, event: id }, { $set: { status: b.status, teamName: b.teamName ?? null, placement: b.placement ?? null } }, { upsert: true, new: true, includeResultMetadata: true });
  if (b.status === 'participated') await recordActivity(req.user!.id, 'participation', id);
  res.json({ participation: { status: b.status, teamName: b.teamName ?? null, placement: b.placement ?? null, source: 'user-reported' }, created: !r.lastErrorObject?.updatedExisting });
}));
events.delete('/:id/participation', requireAuth, ah(async (req, res) => {
  await Participation.deleteOne({ user: req.user!.id, event: parse(objectId, req.params.id) });
  res.json({ ok: true });
}));
