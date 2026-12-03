import { Types } from 'mongoose';
import { Bookmark, CtfEvent, Participation, Reminder } from '../db/models/index.js';
import { syncStatus } from './ctftime/sync.js';

let cached: { at: number; v: Awaited<ReturnType<typeof syncStatus>> } | null = null;
export async function freshness() {
  if (cached && Date.now() - cached.at < 20_000) return cached.v;
  const v = await syncStatus();
  cached = { at: Date.now(), v };
  return v;
}
export const resetFreshnessCache = () => { cached = null; };

export async function userFlags(userId: string | undefined, eventIds: Types.ObjectId[] | string[]) {
  const map = new Map<string, { bookmarked: boolean; reminders: number[]; participation: string | null }>();
  if (!userId || !eventIds.length) return map;
  const [marks, rems, parts] = await Promise.all([
    Bookmark.find({ user: userId, targetType: 'event', targetId: { $in: eventIds } }, { targetId: 1 }).lean(),
    Reminder.find({ user: userId, event: { $in: eventIds }, status: 'pending' }, { event: 1, minutesBefore: 1 }).lean(),
    Participation.find({ user: userId, event: { $in: eventIds } }, { event: 1, status: 1 }).lean(),
  ]);
  const get = (id: string) => { let f = map.get(id); if (!f) { f = { bookmarked: false, reminders: [], participation: null }; map.set(id, f); } return f; };
  marks.forEach((m) => { get(String(m.targetId)).bookmarked = true; });
  rems.forEach((r) => { get(String(r.event)).reminders.push(r.minutesBefore); });
  parts.forEach((p) => { get(String(p.event)).participation = p.status; });
  return map;
}

export const overlaps = (a: { start: Date; finish: Date }, b: { start: Date; finish: Date }) => +a.start < +b.finish && +b.start < +a.finish;

/** Events the user committed to (bookmarked or planning/participating) that overlap the given event. */
export async function conflictsFor(userId: string, ev: { _id: Types.ObjectId; start: Date; finish: Date }) {
  const [marks, parts] = await Promise.all([
    Bookmark.find({ user: userId, targetType: 'event' }, { targetId: 1 }).lean(),
    Participation.find({ user: userId }, { event: 1 }).lean(),
  ]);
  const ids = [...new Set([...marks.map((m) => String(m.targetId)), ...parts.map((p) => String(p.event))])].filter((i) => i !== String(ev._id));
  if (!ids.length) return [];
  return CtfEvent.find({ _id: { $in: ids }, start: { $lt: ev.finish }, finish: { $gt: ev.start } }, { title: 1, start: 1, finish: 1 }).lean();
}

export async function recommend(userId: string, limit: number) {
  const now = new Date();
  const [marks, parts] = await Promise.all([
    Bookmark.find({ user: userId, targetType: 'event' }, { targetId: 1 }).lean(),
    Participation.find({ user: userId }, { event: 1 }).lean(),
  ]);
  const seedIds = [...marks.map((m) => m.targetId), ...parts.map((p) => p.event)];
  const seeds = seedIds.length ? await CtfEvent.find({ _id: { $in: seedIds } }, { organizers: 1, format: 1, onsite: 1, weight: 1 }).lean() : [];
  const orgIds = new Set(seeds.flatMap((s) => s.organizers.map((o) => o.id)));
  const formats = new Map<string, number>();
  seeds.forEach((s) => { if (s.format) formats.set(s.format, (formats.get(s.format) ?? 0) + 1); });
  const weights = seeds.map((s) => s.weight).filter((w): w is number => typeof w === 'number');
  const avgW = weights.length ? weights.reduce((a, b) => a + b, 0) / weights.length : null;
  const pool = await CtfEvent.find({ finish: { $gte: now }, _id: { $nin: seedIds } }).sort({ start: 1 }).limit(150).lean();
  const scored = pool.map((e) => {
    let score = 0; const reasons: string[] = [];
    if (e.organizers.some((o) => orgIds.has(o.id))) { score += 5; reasons.push('Same organizer as events you saved'); }
    if (e.format && formats.has(e.format)) { score += 2 + Math.min(2, formats.get(e.format)! * 0.5); reasons.push(`${e.format} format you follow`); }
    if (avgW !== null && typeof e.weight === 'number') { score += Math.max(0, 2 - Math.abs(e.weight - avgW) / 30); }
    else if (typeof e.weight === 'number') { score += Math.min(3, e.weight / 40); if (e.weight >= 40) reasons.push('Highly rated on CTFtime'); }
    const days = (+e.start - +now) / 86_400_000;
    if (days >= 0 && days < 14) score += 1.5 - days / 14;
    return { e, score, reason: reasons[0] ?? (+e.start <= +now ? 'Live now' : 'Starting soon') };
  });
  scored.sort((a, b) => b.score - a.score || +a.e.start - +b.e.start);
  return scored.slice(0, limit);
}
