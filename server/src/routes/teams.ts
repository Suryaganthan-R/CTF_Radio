import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Team, TeamMember, User, RecruitmentPost, TeamResult, CtfEvent, StoredImage } from '../db/models/index.js';
import { imageBody, saveImage, sendImage, imageUrl } from '../lib/images.js';
import { env } from '../config/env.js';
import { buildAnalytics } from '../services/teamAnalytics.js';
import { ah, parse, objectId, escapeRegex, oid } from '../lib/http.js';
import { notFound, forbidden, conflict, badRequest } from '../lib/errors.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/security.js';
import { CATEGORIES } from '../db/constants.js';
import { recordActivity } from '../services/progress.js';
import { notifyUser } from '../services/notify.js';

export const teams = Router();
export const recruitment = Router();

const teamShape = z.object({
  name: z.string().trim().min(2).max(32).regex(/^[\w .\-]+$/, 'Letters, numbers, spaces, . _ - only'),
  description: z.string().trim().max(500).default(''),
  categories: z.array(z.enum(CATEGORIES)).max(8).default([]),
  availability: z.string().trim().max(120).nullable().default(null),
  country: z.string().trim().length(2).toUpperCase().nullable().default(null),
  organization: z.string().trim().max(80).nullable().default(null),
  contact: z.string().trim().max(200).nullable().default(null),
  maxMembers: z.number().int().min(1).max(50).default(10),
  recruiting: z.boolean().default(true),
}).strict();

/** PATCH body: every field optional with NO defaults (a partial update must never reset untouched fields). */
const teamPatch = z.object({
  name: teamShape.shape.name, description: z.string().trim().max(500), categories: z.array(z.enum(CATEGORIES)).max(8),
  availability: z.string().trim().max(120).nullable(), country: z.string().trim().length(2).toUpperCase().nullable(), organization: z.string().trim().max(80).nullable(),
  contact: z.string().trim().max(200).nullable(), maxMembers: z.number().int().min(1).max(50), recruiting: z.boolean(),
}).partial().strict();

const ser = (t: any, me?: { role?: string; status?: string } | null) => ({
  id: String(t._id), name: t.name, description: t.description, categories: t.categories, availability: t.availability, country: t.country, organization: t.organization,
  maxMembers: t.maxMembers, memberCount: t.memberCount, recruiting: t.recruiting && t.memberCount < t.maxMembers, owner: t.owner && t.owner.username ? { id: String(t.owner._id), username: t.owner.username, avatarUrl: t.owner.avatarUrl ?? null } : String(t.owner),
  logoUrl: t.logoUpdatedAt ? imageUrl(env.PUBLIC_API_URL, `/v1/teams/${t._id}/logo`, t.logoUpdatedAt) : null,
  createdAt: t.createdAt, membership: me ? { role: me.role, status: me.status } : null,
  ...(me?.status === 'active' ? { contact: t.contact } : {}),
});

async function myMembership(teamId: string, userId?: string) {
  return userId ? TeamMember.findOne({ team: teamId, user: userId }).lean() : null;
}
async function requireManager(teamId: string, userId: string) {
  const m = await TeamMember.findOne({ team: teamId, user: userId, status: 'active' }).lean();
  if (!m || (m.role !== 'owner' && m.role !== 'admin')) throw forbidden('Only team owners and admins can do this');
  return m;
}

teams.post('/', requireAuth, writeLimiter, ah(async (req, res) => {
  const b = parse(teamShape, req.body);
  if ((await TeamMember.countDocuments({ user: req.user!.id, role: 'owner', status: 'active' })) >= 5) throw badRequest('You can own at most 5 teams');
  const session = await mongoose.startSession();
  let team;
  try {
    await session.withTransaction(async () => {
      const [t] = await Team.create([{ ...b, nameLower: b.name.toLowerCase(), owner: req.user!.id }], { session });
      await TeamMember.create([{ team: t!._id, user: req.user!.id, role: 'owner', status: 'active' }], { session });
      team = t;
    });
  } catch (e) { if ((e as { code?: number }).code === 11000) throw conflict('A team with that name already exists'); throw e; } finally { await session.endSession(); }
  await recordActivity(req.user!.id, 'team_join', (team as any)._id);
  res.status(201).json({ team: ser((team as any).toObject(), { role: 'owner', status: 'active' }) });
}));

teams.get('/', optionalAuth, ah(async (req, res) => {
  const q = parse(z.object({ q: z.string().trim().max(60).optional(), category: z.enum(CATEGORIES).optional(), recruiting: z.enum(['true', 'false']).optional(), limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.coerce.number().int().min(0).default(0) }).strict(), req.query);
  const f: Record<string, unknown> = {};
  if (q.q) f.$or = [{ nameLower: { $regex: escapeRegex(q.q.toLowerCase()) } }, { organization: { $regex: escapeRegex(q.q), $options: 'i' } }, { categories: q.q.toLowerCase() }];
  if (q.category) f.categories = q.category;
  if (q.recruiting === 'true') f.recruiting = true;
  const rows = await Team.find(f).sort({ memberCount: -1, createdAt: -1, _id: 1 }).skip(q.cursor).limit(q.limit + 1).lean();
  const page = rows.slice(0, q.limit);
  const mine = req.user ? await TeamMember.find({ user: req.user.id, team: { $in: page.map((t) => t._id) } }).lean() : [];
  const mm = new Map(mine.map((m) => [String(m.team), m]));
  res.json({ items: page.map((t) => ser(t, mm.get(String(t._id)) ?? null)), nextCursor: rows.length > q.limit ? String(q.cursor + q.limit) : null });
}));

teams.get('/mine', requireAuth, ah(async (req, res) => {
  const ms = await TeamMember.find({ user: req.user!.id, status: 'active' }).populate('team').lean();
  res.json({ items: ms.filter((m) => m.team).map((m) => ser(m.team, m)) });
}));
teams.get('/invitations', requireAuth, ah(async (req, res) => {
  const ms = await TeamMember.find({ user: req.user!.id, status: 'invited' }).populate('team', 'name memberCount description').populate('invitedBy', 'username').lean();
  res.json({ items: ms.filter((m) => m.team).map((m) => ({ teamId: String((m.team as any)._id), team: (m.team as any).name, memberCount: (m.team as any).memberCount, invitedBy: (m.invitedBy as any)?.username ?? null })) });
}));

teams.get('/:id', optionalAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const t = await Team.findById(id).populate('owner', 'username avatarUrl').lean();
  if (!t) throw notFound('Team not found');
  res.json({ team: ser(t, await myMembership(id, req.user?.id)) });
}));
teams.patch('/:id', requireAuth, writeLimiter, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  await requireManager(id, req.user!.id);
  const b = parse(teamPatch, req.body);
  const t = await Team.findById(id);
  if (!t) throw notFound();
  if (b.maxMembers !== undefined && b.maxMembers < t.memberCount) throw badRequest(`Max members cannot be below the current ${t.memberCount} members`);
  if (b.name && b.name.toLowerCase() !== t.nameLower) { if (await Team.exists({ nameLower: b.name.toLowerCase() })) throw conflict('A team with that name already exists'); t.nameLower = b.name.toLowerCase(); }
  Object.assign(t, b);
  await t.save().catch((e: { code?: number }) => { if (e.code === 11000) throw conflict('A team with that name already exists'); throw e; });
  res.json({ team: ser(t.toObject(), await myMembership(id, req.user!.id)) });
}));
teams.delete('/:id', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const t = await Team.findById(id);
  if (!t) throw notFound();
  if (String(t.owner) !== req.user!.id && req.user!.role !== 'admin') throw forbidden('Only the owner can delete the team');
  await Promise.all([Team.deleteOne({ _id: id }), TeamMember.deleteMany({ team: id }), RecruitmentPost.deleteMany({ team: id }), TeamResult.deleteMany({ team: id }), StoredImage.deleteOne({ kind: 'team', owner: id })]);
  res.json({ ok: true });
}));

// ---- logo ----
teams.get('/:id/logo', ah(async (req, res) => { await sendImage(res, 'team', parse(objectId, req.params.id)); }));
teams.put('/:id/logo', requireAuth, writeLimiter, imageBody, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  await requireManager(id, req.user!.id);
  await saveImage('team', id, req.body);
  const t = await Team.findByIdAndUpdate(id, { logoUpdatedAt: new Date() }, { new: true }).populate('owner', 'username avatarUrl').lean();
  if (!t) throw notFound();
  res.json({ team: ser(t, await myMembership(id, req.user!.id)) });
}));
teams.delete('/:id/logo', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  await requireManager(id, req.user!.id);
  await StoredImage.deleteOne({ kind: 'team', owner: id });
  const t = await Team.findByIdAndUpdate(id, { logoUpdatedAt: null }, { new: true }).populate('owner', 'username avatarUrl').lean();
  if (!t) throw notFound();
  res.json({ team: ser(t, await myMembership(id, req.user!.id)) });
}));

teams.get('/:id/members', optionalAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const mine = await myMembership(id, req.user?.id);
  const isMgr = mine?.status === 'active' && (mine.role === 'owner' || mine.role === 'admin');
  const rows = await TeamMember.find({ team: id, ...(isMgr ? {} : { status: 'active' }) }).sort({ role: 1, createdAt: 1 }).populate('user', 'username avatarUrl categories').lean();
  res.json({ items: rows.filter((m) => m.user).map((m) => ({ userId: String((m.user as any)._id), username: (m.user as any).username, avatarUrl: (m.user as any).avatarUrl ?? null, categories: (m.user as any).categories, role: m.role, status: m.status })) });
}));

// Joining: users request, managers approve. Pending invitations are accepted by the invitee.
teams.post('/:id/join', requireAuth, writeLimiter, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const t = await Team.findById(id).lean();
  if (!t) throw notFound('Team not found');
  const ex = await TeamMember.findOne({ team: id, user: req.user!.id });
  if (ex?.status === 'active') throw conflict('You are already a member');
  if (ex?.status === 'invited') return void res.json(await accept(id, req.user!.id));
  if (ex?.status === 'requested') return void res.json({ status: 'requested' });
  if (t.memberCount >= t.maxMembers) throw badRequest('This team is full');
  if (!t.recruiting) throw badRequest('This team is not recruiting');
  await TeamMember.create({ team: id, user: req.user!.id, role: 'member', status: 'requested' });
  await notifyUser(t.owner, 'teamInvites', 'New join request', `${req.user!.username} wants to join ${t.name}`, { teamId: id, type: 'join_request' });
  res.status(201).json({ status: 'requested' });
}));

async function accept(teamId: string, userId: string) {
  const t = await Team.findOneAndUpdate({ _id: teamId, $expr: { $lt: ['$memberCount', '$maxMembers'] } }, { $inc: { memberCount: 1 } }, { new: true });
  if (!t) throw badRequest('This team is full');
  await TeamMember.updateOne({ team: teamId, user: userId }, { status: 'active', role: 'member' });
  await recordActivity(userId, 'team_join', teamId);
  return { status: 'active' };
}
teams.post('/:id/invitations/accept', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const m = await TeamMember.findOne({ team: id, user: req.user!.id, status: 'invited' });
  if (!m) throw notFound('No invitation found');
  res.json(await accept(id, req.user!.id));
}));
teams.post('/:id/invitations/decline', requireAuth, ah(async (req, res) => {
  await TeamMember.deleteOne({ team: parse(objectId, req.params.id), user: req.user!.id, status: 'invited' });
  res.json({ ok: true });
}));
teams.post('/:id/invite', requireAuth, writeLimiter, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  await requireManager(id, req.user!.id);
  const { username } = parse(z.object({ username: z.string().trim().regex(/^[A-Za-z0-9_]{3,24}$/) }).strict(), req.body);
  const [t, u] = await Promise.all([Team.findById(id).lean(), User.findOne({ usernameLower: username.toLowerCase(), status: 'active' }, { _id: 1 }).lean()]);
  if (!t) throw notFound();
  if (!u) throw notFound('No such user');
  if (t.memberCount >= t.maxMembers) throw badRequest('This team is full');
  const ex = await TeamMember.findOne({ team: id, user: u._id });
  if (ex?.status === 'active') throw conflict('Already a member');
  if (ex?.status === 'requested') { return void res.json(await accept(id, String(u._id))); }
  if (!ex) await TeamMember.create({ team: id, user: u._id, status: 'invited', invitedBy: req.user!.id });
  await notifyUser(u._id, 'teamInvites', `Invitation to ${t.name}`, `${req.user!.username} invited you to join ${t.name}`, { teamId: id, type: 'team_invite' });
  res.status(201).json({ status: 'invited' });
}));
teams.post('/:id/members/:userId/approve', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id); const uid = parse(objectId, req.params.userId);
  await requireManager(id, req.user!.id);
  const m = await TeamMember.findOne({ team: id, user: uid, status: 'requested' });
  if (!m) throw notFound('No pending request');
  const r = await accept(id, uid);
  const t = await Team.findById(id, { name: 1 }).lean();
  await notifyUser(uid, 'teamInvites', 'Request approved', `You joined ${t?.name}`, { teamId: id });
  res.json(r);
}));
teams.patch('/:id/members/:userId', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id); const uid = parse(objectId, req.params.userId);
  const { role } = parse(z.object({ role: z.enum(['admin', 'member']) }).strict(), req.body);
  const t = await Team.findById(id).lean();
  if (!t) throw notFound();
  if (String(t.owner) !== req.user!.id) throw forbidden('Only the owner can change roles');
  if (uid === req.user!.id) throw badRequest('Owner role cannot be changed');
  await TeamMember.updateOne({ team: id, user: uid, status: 'active' }, { role });
  res.json({ ok: true });
}));
const removeMember = async (teamId: string, userId: string) => {
  const m = await TeamMember.findOneAndDelete({ team: teamId, user: userId });
  if (m?.status === 'active') await Team.updateOne({ _id: teamId }, { $inc: { memberCount: -1 } });
};
teams.delete('/:id/members/:userId', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id); const uid = parse(objectId, req.params.userId);
  const t = await Team.findById(id).lean();
  if (!t) throw notFound();
  if (String(t.owner) === uid) throw badRequest('The owner cannot be removed; delete the team or transfer ownership');
  if (uid !== req.user!.id) await requireManager(id, req.user!.id);
  await removeMember(id, uid);
  res.json({ ok: true });
}));
teams.post('/:id/leave', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const t = await Team.findById(id).lean();
  if (!t) throw notFound();
  if (String(t.owner) === req.user!.id) throw badRequest('Owners cannot leave; delete the team or transfer ownership first');
  await removeMember(id, req.user!.id);
  res.json({ ok: true });
}));
teams.post('/:id/transfer', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const { userId } = parse(z.object({ userId: objectId }).strict(), req.body);
  const t = await Team.findById(id);
  if (!t) throw notFound();
  if (String(t.owner) !== req.user!.id) throw forbidden('Only the owner can transfer ownership');
  const target = await TeamMember.findOne({ team: id, user: userId, status: 'active' });
  if (!target) throw badRequest('Target must be an active member');
  t.owner = oid(userId); await t.save();
  target.role = 'owner'; await target.save();
  await TeamMember.updateOne({ team: id, user: req.user!.id }, { role: 'admin' });
  res.json({ ok: true });
}));

// ---- results & analytics ----
const resultBody = z.object({
  eventId: objectId.nullable(),
  eventTitle: z.string().trim().min(2).max(120), eventDate: z.coerce.date().min(new Date('2000-01-01')).max(new Date(Date.now() + 366 * 86_400_000)),
  place: z.number().int().min(1).max(100000).nullable(), totalTeams: z.number().int().min(1).max(100000).nullable(),
  score: z.number().min(0).max(1e9).nullable(), ratingPoints: z.number().min(0).max(1e4).nullable(),
  solved: z.number().int().min(0).max(1000).nullable(), totalChallenges: z.number().int().min(1).max(1000).nullable(),
  categories: z.array(z.object({ category: z.enum(CATEGORIES), solved: z.number().int().min(0).max(1000) }).strict()).max(8).refine((a) => new Set(a.map((x) => x.category)).size === a.length, 'Duplicate category'),
  players: z.array(objectId).max(50), notes: z.string().trim().max(500),
}).partial().strict();
const resultCreate = resultBody.refine((b) => !!b.eventId || (!!b.eventTitle && !!b.eventDate), { message: 'Pick an event, or give an event name and date' })
  .refine((b) => b.place == null || b.totalTeams == null || b.place <= b.totalTeams, { message: 'Place cannot be worse than the number of teams' });

const serResult = (r: any) => ({
  id: String(r._id), eventId: r.event ? String(r.event) : null, eventTitle: r.eventTitle, eventDate: r.eventDate, place: r.place, totalTeams: r.totalTeams, score: r.score,
  ratingPoints: r.ratingPoints, solved: r.solved, totalChallenges: r.totalChallenges, categories: r.categories ?? [], notes: r.notes,
  players: (r.players ?? []).map((p: any) => p?.username ? { id: String(p._id), username: p.username, avatarUrl: p.avatarUrl ?? null } : null).filter(Boolean), createdAt: r.createdAt,
});

async function resolveResultInput(teamId: string, b: z.infer<typeof resultBody>) {
  const out: Record<string, unknown> = { ...b };
  delete out.eventId;
  if (b.eventId) {
    const ev = await CtfEvent.findById(b.eventId, { title: 1, start: 1 }).lean();
    if (!ev) throw badRequest('Unknown event');
    out.event = ev._id; out.eventTitle = b.eventTitle ?? ev.title; out.eventDate = b.eventDate ?? ev.start;
  } else if (b.eventId === null) out.event = null;
  if (b.players) {
    const ok = await TeamMember.countDocuments({ team: teamId, status: 'active', user: { $in: b.players } });
    if (ok !== new Set(b.players).size) throw badRequest('Players must be active team members');
  }
  return out;
}

teams.get('/:id/results', ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  const rows = await TeamResult.find({ team: id }).sort({ eventDate: -1 }).limit(500).populate('players', 'username avatarUrl').lean();
  res.json({ items: rows.map(serResult) });
}));
teams.post('/:id/results', requireAuth, writeLimiter, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  await requireManager(id, req.user!.id);
  const b = parse(resultCreate, req.body);
  if ((await TeamResult.countDocuments({ team: id })) >= 500) throw badRequest('Result history is full (500 entries)');
  const data = await resolveResultInput(id, b);
  let doc;
  try { doc = await TeamResult.create({ ...data, team: id, addedBy: req.user!.id }); }
  catch (e) { if ((e as { code?: number }).code === 11000) throw conflict('This event is already in the team history'); throw e; }
  await doc.populate('players', 'username avatarUrl');
  res.status(201).json({ result: serResult(doc.toObject()) });
}));
teams.patch('/:id/results/:rid', requireAuth, writeLimiter, ah(async (req, res) => {
  const id = parse(objectId, req.params.id); const rid = parse(objectId, req.params.rid);
  await requireManager(id, req.user!.id);
  const b = parse(resultBody, req.body);
  const r = await TeamResult.findOne({ _id: rid, team: id });
  if (!r) throw notFound('Result not found');
  const data = await resolveResultInput(id, b);
  Object.assign(r, data);
  if (r.place != null && r.totalTeams != null && r.place > r.totalTeams) throw badRequest('Place cannot be worse than the number of teams');
  try { await r.save(); } catch (e) { if ((e as { code?: number }).code === 11000) throw conflict('This event is already in the team history'); throw e; }
  await r.populate('players', 'username avatarUrl');
  res.json({ result: serResult(r.toObject()) });
}));
teams.delete('/:id/results/:rid', requireAuth, ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  await requireManager(id, req.user!.id);
  await TeamResult.deleteOne({ _id: parse(objectId, req.params.rid), team: id });
  res.json({ ok: true });
}));
teams.get('/:id/analytics', ah(async (req, res) => {
  const id = parse(objectId, req.params.id);
  if (!(await Team.exists({ _id: id }))) throw notFound('Team not found');
  const rows = await TeamResult.find({ team: id }).sort({ eventDate: 1 }).limit(500).populate('players', 'username avatarUrl').lean();
  res.json({ analytics: buildAnalytics(rows as any[]), provenance: 'team-reported' });
}));

// ---- recruitment posts ----
const recShape = z.object({
  teamId: objectId.nullable().default(null),
  title: z.string().trim().min(4).max(120), body: z.string().trim().min(10).max(2000),
  skills: z.array(z.enum(CATEGORIES)).max(8).default([]), availability: z.string().trim().max(120).nullable().default(null),
}).strict();
const serRec = (p: any) => ({ id: String(p._id), kind: p.kind, title: p.title, body: p.body, skills: p.skills, availability: p.availability, status: p.status, createdAt: p.createdAt, expiresAt: p.expiresAt,
  author: p.author?.username ? { id: String(p.author._id), username: p.author.username, avatarUrl: p.author.avatarUrl ?? null } : null, team: p.team?.name ? { id: String(p.team._id), name: p.team.name, memberCount: p.team.memberCount, maxMembers: p.team.maxMembers } : null });

recruitment.post('/', requireAuth, writeLimiter, ah(async (req, res) => {
  const b = parse(recShape, req.body);
  if (b.teamId) await requireManager(b.teamId, req.user!.id);
  if ((await RecruitmentPost.countDocuments({ author: req.user!.id, status: 'open' })) >= 5) throw badRequest('You can have at most 5 open recruitment posts');
  const p = await RecruitmentPost.create({ team: b.teamId, author: req.user!.id, kind: b.teamId ? 'team_hiring' : 'player_seeking', title: b.title, body: b.body, skills: b.skills, availability: b.availability, expiresAt: new Date(Date.now() + 30 * 86_400_000) });
  res.status(201).json({ post: serRec(p.toObject()) });
}));
recruitment.get('/', ah(async (req, res) => {
  const q = parse(z.object({ q: z.string().trim().max(60).optional(), skill: z.enum(CATEGORIES).optional(), kind: z.enum(['team_hiring', 'player_seeking']).optional(), limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.coerce.number().int().min(0).default(0) }).strict(), req.query);
  const f: Record<string, unknown> = { status: 'open', expiresAt: { $gt: new Date() } };
  if (q.skill) f.skills = q.skill; if (q.kind) f.kind = q.kind;
  if (q.q) f.$text = { $search: q.q };
  const rows = await RecruitmentPost.find(f).sort({ createdAt: -1, _id: 1 }).skip(q.cursor).limit(q.limit + 1).populate('author', 'username avatarUrl').populate('team', 'name memberCount maxMembers').lean();
  res.json({ items: rows.slice(0, q.limit).map(serRec), nextCursor: rows.length > q.limit ? String(q.cursor + q.limit) : null });
}));
recruitment.post('/:id/close', requireAuth, ah(async (req, res) => {
  const p = await RecruitmentPost.findById(parse(objectId, req.params.id));
  if (!p) throw notFound();
  if (String(p.author) !== req.user!.id && req.user!.role === 'user') throw forbidden();
  p.status = 'closed'; await p.save();
  res.json({ ok: true });
}));
