import { Router } from 'express';
import { z } from 'zod';
import { User, DeviceToken, Notification, Bookmark, Reminder, Participation, CtfEvent, Writeup, Achievement, UserActivity, TeamMember, Announcement } from '../db/models/index.js';
import { ah, parse, objectId, escapeRegex, oid } from '../lib/http.js';
import { notFound } from '../lib/errors.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/security.js';
import { serializeMe, serializeEvent, serializePublicUser } from '../lib/serialize.js';
import { CATEGORIES } from '../db/constants.js';
import { ACHIEVEMENTS, computeStats, computeStreak } from '../services/progress.js';
import { Expo } from 'expo-server-sdk';
import { userFlags } from '../services/events.js';
import { imageBody, saveImage, sendImage, imageUrl } from '../lib/images.js';
import { env } from '../config/env.js';
import { StoredImage } from '../db/models/index.js';

export const me = Router();
export const users = Router();
export const notifications = Router();
export const announcements = Router();

me.get('/', requireAuth, ah(async (req, res) => {
  const u = await User.findById(req.user!.id).select('+passwordHash').lean();
  const out = serializeMe(u!); out.hasPassword = !!u!.passwordHash;
  res.json({ user: out });
}));

const prefsShape = z.object({ reminders: z.boolean(), startingSoon: z.boolean(), savedEventUpdates: z.boolean(), teamInvites: z.boolean(), recruitment: z.boolean(), community: z.boolean(), announcements: z.boolean() }).partial().strict();
const patchBody = z.object({
  username: z.string().trim().regex(/^[A-Za-z0-9_]{3,24}$/).optional(),
  bio: z.string().trim().max(280).optional(),
  country: z.string().trim().length(2).toUpperCase().nullable().optional(),
  organization: z.string().trim().max(80).nullable().optional(),
  avatarUrl: z.string().url().max(500).refine((u) => u.startsWith('https://'), 'Avatar must be an https URL').nullable().optional(),
  interests: z.array(z.string().trim().min(1).max(30)).max(12).optional(),
  categories: z.array(z.enum(CATEGORIES)).max(8).optional(),
  publicProfile: z.boolean().optional(),
  timezone: z.string().max(64).nullable().optional(),
  defaultReminderMinutes: z.array(z.number().int().min(1).max(20160)).max(5).optional(),
  notificationPrefs: prefsShape.optional(),
}).strict();
me.patch('/', requireAuth, writeLimiter, ah(async (req, res) => {
  const b = parse(patchBody, req.body);
  const user = await User.findById(req.user!.id);
  if (!user) throw notFound();
  const { notificationPrefs, username, ...rest } = b;
  if (username && username.toLowerCase() !== user.usernameLower) {
    if (await User.exists({ usernameLower: username.toLowerCase(), _id: { $ne: user._id } })) return void res.status(409).json({ error: { code: 'conflict', message: 'That username is taken' } });
    user.username = username; user.usernameLower = username.toLowerCase();
  }
  Object.assign(user, rest);
  if (notificationPrefs) for (const [k, v] of Object.entries(notificationPrefs)) (user.notificationPrefs as unknown as Record<string, boolean>)[k] = v;
  await user.save();
  res.json({ user: serializeMe(user.toObject()) });
}));

// Profile picture upload: raw image bytes (the app resizes to ~512px first). Replaces any previous picture.
me.put('/avatar', requireAuth, writeLimiter, imageBody, ah(async (req, res) => {
  await saveImage('user', req.user!.id, req.body);
  const avatarUrl = imageUrl(env.PUBLIC_API_URL, `/v1/users/${req.user!.id}/avatar`, Date.now());
  const user = await User.findByIdAndUpdate(req.user!.id, { avatarUrl }, { new: true });
  if (!user) throw notFound();
  res.json({ user: serializeMe(user.toObject()) });
}));
me.delete('/avatar', requireAuth, ah(async (req, res) => {
  await StoredImage.deleteOne({ kind: 'user', owner: req.user!.id });
  const user = await User.findByIdAndUpdate(req.user!.id, { avatarUrl: null }, { new: true });
  if (!user) throw notFound();
  res.json({ user: serializeMe(user.toObject()) });
}));

me.get('/stats', requireAuth, ah(async (req, res) => {
  const uid = oid(req.user!.id);
  const [stats, streak, unlocked, activity] = await Promise.all([
    computeStats(uid), computeStreak(uid), Achievement.find({ user: uid }).lean(),
    UserActivity.aggregate<{ _id: string; n: number }>([
      { $match: { user: uid, at: { $gte: new Date(Date.now() - 30 * 86_400_000) } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$at' } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } },
    ]),
  ]);
  const got = new Map(unlocked.map((a) => [a.key, a.unlockedAt]));
  res.json({
    stats: { savedEvents: stats.bookmarks, participated: stats.participated, writeups: stats.writeups, teams: stats.teams, posts: stats.posts, comments: stats.comments, currentStreak: streak.current, longestStreak: streak.longest },
    achievements: ACHIEVEMENTS.map((a) => ({ key: a.key, title: a.title, description: a.description, icon: a.icon, unlockedAt: got.get(a.key) ?? null })),
    activity, // [{_id:'YYYY-MM-DD', n}] days with zero activity are omitted, not zero-filled by the server
    provenance: 'system-verified',
  });
}));

me.get('/bookmarks/events', requireAuth, ah(async (req, res) => {
  const marks = await Bookmark.find({ user: req.user!.id, targetType: 'event' }).sort({ createdAt: -1 }).limit(200).lean();
  const evs = await CtfEvent.find({ _id: { $in: marks.map((m) => m.targetId) } }).lean();
  const byId = new Map(evs.map((e) => [String(e._id), e]));
  const flags = await userFlags(req.user!.id, evs.map((e) => e._id));
  res.json({ items: marks.map((m) => byId.get(String(m.targetId))).filter((e): e is NonNullable<typeof e> => !!e).map((e) => serializeEvent(e, flags.get(String(e._id)))) });
}));
me.get('/bookmarks/writeups', requireAuth, ah(async (req, res) => {
  const marks = await Bookmark.find({ user: req.user!.id, targetType: 'writeup' }).sort({ createdAt: -1 }).limit(100).lean();
  const ws = await Writeup.find({ _id: { $in: marks.map((m) => m.targetId) }, status: 'visible' }, { body: 0 }).populate('author', 'username avatarUrl').lean();
  res.json({ items: ws.map((w) => ({ ...w, id: String(w._id), _id: undefined, author: serializePublicUser(w.author as never) })) });
}));
me.get('/reminders', requireAuth, ah(async (req, res) => {
  const rows = await Reminder.find({ user: req.user!.id, status: 'pending', fireAt: { $gt: new Date() } }).sort({ fireAt: 1 }).limit(100).populate('event', 'title start').lean();
  res.json({ items: rows.map((r) => ({ id: String(r._id), minutesBefore: r.minutesBefore, fireAt: r.fireAt, event: { id: String((r.event as any)._id), title: (r.event as any).title, start: (r.event as any).start } })) });
}));
me.get('/participations', requireAuth, ah(async (req, res) => {
  const rows = await Participation.find({ user: req.user!.id }).sort({ updatedAt: -1 }).limit(200).populate('event', 'title start finish logo').lean();
  res.json({ items: rows.filter((r) => r.event).map((r) => ({ id: String(r._id), status: r.status, teamName: r.teamName, placement: r.placement, source: 'user-reported', event: { id: String((r.event as any)._id), title: (r.event as any).title, start: (r.event as any).start, logo: (r.event as any).logo } })) });
}));

const deviceBody = z.object({ token: z.string().min(10).max(200), platform: z.enum(['android', 'ios']) }).strict();
me.put('/devices', requireAuth, writeLimiter, ah(async (req, res) => {
  const b = parse(deviceBody, req.body);
  if (!Expo.isExpoPushToken(b.token)) return void res.status(400).json({ error: { code: 'bad_request', message: 'Not a valid Expo push token' } });
  await DeviceToken.updateOne({ token: b.token }, { $set: { user: req.user!.id, platform: b.platform, lastSeenAt: new Date() } }, { upsert: true });
  res.json({ ok: true });
}));
me.delete('/devices', requireAuth, ah(async (req, res) => {
  const b = parse(z.object({ token: z.string().max(200) }).strict(), req.body);
  await DeviceToken.deleteOne({ token: b.token, user: req.user!.id });
  res.json({ ok: true });
}));

// ---- public profiles ----
users.get('/', requireAuth, ah(async (req, res) => {
  const q = parse(z.string().trim().min(2).max(24), req.query.q);
  const rows = await User.find({ usernameLower: { $regex: '^' + escapeRegex(q.toLowerCase()) }, status: 'active' }, { username: 1, avatarUrl: 1 }).limit(10).lean();
  res.json({ items: rows.map(serializePublicUser) });
}));
users.get('/:id/avatar', ah(async (req, res) => { await sendImage(res, 'user', parse(objectId, req.params.id)); }));
users.get('/:username', optionalAuth, ah(async (req, res) => {
  const name = parse(z.string().regex(/^[A-Za-z0-9_]{3,24}$/), req.params.username).toLowerCase();
  const u = await User.findOne({ usernameLower: name, status: 'active' }).lean();
  const self = req.user && u && String(u._id) === req.user.id;
  if (!u || (!u.publicProfile && !self)) throw notFound('Profile not found');
  const [stats, streak, unlocked, teams, recentWriteups] = await Promise.all([
    computeStats(u._id), computeStreak(u._id), Achievement.find({ user: u._id }).lean(),
    TeamMember.find({ user: u._id, status: 'active' }).populate('team', 'name memberCount').lean(),
    Writeup.find({ author: u._id, status: 'visible' }, { title: 1, ctfName: 1, category: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(5).lean(),
  ]);
  const got = new Map(unlocked.map((a) => [a.key, a.unlockedAt]));
  res.json({
    profile: { id: String(u._id), username: u.username, avatarUrl: u.avatarUrl, bio: u.bio, country: u.country, organization: u.organization, interests: u.interests, categories: u.categories, joinedAt: (u as any).createdAt },
    stats: { savedEvents: stats.bookmarks, participated: stats.participated, writeups: stats.writeups, teams: stats.teams, currentStreak: streak.current },
    achievements: ACHIEVEMENTS.filter((a) => got.has(a.key)).map((a) => ({ key: a.key, title: a.title, icon: a.icon, unlockedAt: got.get(a.key) })),
    teams: teams.filter((t) => t.team).map((t) => ({ id: String((t.team as any)._id), name: (t.team as any).name, memberCount: (t.team as any).memberCount, role: t.role })),
    writeups: recentWriteups.map((w) => ({ id: String(w._id), title: w.title, ctfName: w.ctfName, category: w.category, createdAt: (w as any).createdAt })),
    provenance: { stats: 'system-verified', bio: 'user-reported', organization: 'user-reported', country: 'user-reported' },
  });
}));

// ---- notifications ----
notifications.get('/', requireAuth, ah(async (req, res) => {
  const limit = Math.min(50, Number(req.query.limit) || 30);
  const before = typeof req.query.cursor === 'string' && /^\d+$/.test(req.query.cursor) ? new Date(Number(req.query.cursor)) : null;
  const rows = await Notification.find({ user: req.user!.id, ...(before ? { createdAt: { $lt: before } } : {}) }, { pushTickets: 0 }).sort({ createdAt: -1 }).limit(limit + 1).lean();
  const page = rows.slice(0, limit);
  res.json({ items: page.map((n) => ({ id: String(n._id), type: n.type, title: n.title, body: n.body, data: n.data, readAt: n.readAt, createdAt: (n as any).createdAt })), nextCursor: rows.length > limit ? String(+(page[page.length - 1] as any).createdAt) : null, unread: await Notification.countDocuments({ user: req.user!.id, readAt: null }) });
}));
notifications.get('/unread-count', requireAuth, ah(async (req, res) => { res.json({ unread: await Notification.countDocuments({ user: req.user!.id, readAt: null }) }); }));
notifications.post('/read-all', requireAuth, ah(async (req, res) => { await Notification.updateMany({ user: req.user!.id, readAt: null }, { readAt: new Date() }); res.json({ ok: true }); }));
notifications.post('/:id/read', requireAuth, ah(async (req, res) => { await Notification.updateOne({ _id: parse(objectId, req.params.id), user: req.user!.id }, { readAt: new Date() }); res.json({ ok: true }); }));

announcements.get('/', ah(async (_req, res) => {
  const rows = await Announcement.find({ active: true }).sort({ createdAt: -1 }).limit(5).lean();
  res.json({ items: rows.map((a) => ({ id: String(a._id), title: a.title, body: a.body, createdAt: (a as any).createdAt })) });
}));
