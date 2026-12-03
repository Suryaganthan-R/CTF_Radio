import { CtfEvent, SyncRun, Bookmark, Reminder } from '../../db/models/index.js';
import { logger } from '../../lib/logger.js';
import { ctftimeGet, type FetchOpts } from './client.js';
import { ctftimeEventSchema, ctftimeEventListSchema } from './schemas.js';
import { normalizeEvent, hashEvent, type NormalizedEvent } from './normalize.js';
import { notifyUsers } from '../notify.js';

export type SyncKind = 'upcoming' | 'running' | 'past' | 'manual';
const DAY = 86_400_000;
const WINDOWS: Record<Exclude<SyncKind, 'manual'>, () => [number, number]> = {
  upcoming: () => [Date.now(), Date.now() + 270 * DAY],
  running: () => [Date.now() - 21 * DAY, Date.now() + 21 * DAY],
  past: () => [Date.now() - 120 * DAY, Date.now()],
};

export interface SyncResult { runId: string; ok: boolean; fetched: number; inserted: number; updated: number; unchanged: number; invalid: number; attempts: number; error: string | null }

export async function ingest(rawList: unknown[], now = new Date()) {
  let invalid = 0;
  const events: NormalizedEvent[] = [];
  for (const raw of rawList) {
    const p = ctftimeEventSchema.safeParse(raw);
    if (!p.success) { invalid++; logger.warn({ issues: p.error.issues.slice(0, 3) }, 'invalid ctftime event skipped'); continue; }
    events.push(normalizeEvent(p.data));
  }
  const ids = events.map((e) => e.ctftimeId);
  const existing = new Map((await CtfEvent.find({ ctftimeId: { $in: ids } }, { ctftimeId: 1, contentHash: 1, start: 1, finish: 1, title: 1 }).lean()).map((d) => [d.ctftimeId, d]));
  const ops: Parameters<typeof CtfEvent.bulkWrite>[0] = [];
  const changed: { id: string; title: string; scheduleChanged: boolean; start: Date }[] = [];
  let inserted = 0, updated = 0, unchanged = 0;
  for (const e of events) {
    const hash = hashEvent(e);
    const prev = existing.get(e.ctftimeId);
    if (prev && prev.contentHash === hash) {
      unchanged++;
      ops.push({ updateOne: { filter: { ctftimeId: e.ctftimeId }, update: { $set: { lastSyncedAt: now } } } });
      continue;
    }
    if (prev) {
      updated++;
      changed.push({ id: String(prev._id), title: e.title, scheduleChanged: +prev.start !== +e.start || +prev.finish !== +e.finish, start: e.start });
    } else inserted++;
    ops.push({ updateOne: { filter: { ctftimeId: e.ctftimeId }, update: { $set: { ...e, contentHash: hash, lastSyncedAt: now, lastChangedAt: now }, $setOnInsert: { firstSeenAt: now } }, upsert: true } });
  }
  if (ops.length) await CtfEvent.bulkWrite(ops, { ordered: false });
  return { fetched: rawList.length, inserted, updated, unchanged, invalid, changed };
}

async function afterChange(changed: { id: string; title: string; scheduleChanged: boolean; start: Date }[]) {
  for (const c of changed) {
    if (c.scheduleChanged) {
      const rems = await Reminder.find({ event: c.id, status: 'pending' });
      for (const r of rems) { r.fireAt = new Date(+c.start - r.minutesBefore * 60_000); await r.save(); }
    }
    const marks = await Bookmark.find({ targetType: 'event', targetId: c.id }, { user: 1 }).lean();
    if (marks.length) {
      await notifyUsers(marks.map((m) => String(m.user)), 'savedEventUpdates', 'Saved event updated',
        `${c.title} has new details${c.scheduleChanged ? ' (schedule changed)' : ''}.`, { eventId: c.id });
    }
  }
}

export async function runSync(kind: SyncKind = 'manual', opts: FetchOpts & { range?: [number, number] } = {}): Promise<SyncResult> {
  const run = await SyncRun.create({ kind, startedAt: new Date() });
  try {
    const kinds = kind === 'manual' ? (['running', 'upcoming'] as const) : ([kind] as const);
    const agg = { fetched: 0, inserted: 0, updated: 0, unchanged: 0, invalid: 0, attempts: 0 };
    const allChanged: Awaited<ReturnType<typeof ingest>>['changed'] = [];
    for (const k of kinds) {
      const [from, to] = opts.range ?? WINDOWS[k]();
      const { data, attempts } = await ctftimeGet('/events/', { limit: 1000, start: Math.floor(from / 1000), finish: Math.floor(to / 1000) }, opts);
      const list = ctftimeEventListSchema.safeParse(data);
      if (!list.success) throw new Error('CTFtime events response was not an array');
      const r = await ingest(list.data);
      agg.fetched += r.fetched; agg.inserted += r.inserted; agg.updated += r.updated; agg.unchanged += r.unchanged; agg.invalid += r.invalid; agg.attempts += attempts;
      allChanged.push(...r.changed);
    }
    await afterChange(allChanged).catch((e) => logger.error({ err: String(e) }, 'post-sync notifications failed'));
    Object.assign(run, agg, { ok: true, finishedAt: new Date() });
    await run.save();
    logger.info({ kind, ...agg }, 'ctftime sync ok');
    return { runId: String(run._id), ok: true, error: null, ...agg };
  } catch (e) {
    const message = (e as Error).message;
    Object.assign(run, { ok: false, error: message.slice(0, 500), finishedAt: new Date() });
    await run.save();
    logger.error({ kind, err: message }, 'ctftime sync failed');
    return { runId: String(run._id), ok: false, error: message, fetched: 0, inserted: 0, updated: 0, unchanged: 0, invalid: 0, attempts: 0 };
  }
}

export async function syncStatus() {
  const [lastOk, last] = await Promise.all([SyncRun.findOne({ ok: true }).sort({ finishedAt: -1 }).lean(), SyncRun.findOne().sort({ startedAt: -1 }).lean()]);
  const lastSuccessAt = lastOk?.finishedAt ?? null;
  const ageMs = lastSuccessAt ? Date.now() - +lastSuccessAt : null;
  // Data older than 3h is flagged stale so clients never present it as live.
  return { lastSuccessAt, lastAttemptAt: last?.startedAt ?? null, lastError: last && !last.ok ? last.error : null, stale: ageMs === null || ageMs > 3 * 3_600_000 };
}
