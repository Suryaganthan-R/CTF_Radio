import { describe, it, expect, beforeEach } from 'vitest';
import { api, useDb, signup, seedRealEvents, fixture } from './helpers.js';
import { CtfEvent, Reminder, Notification, Bookmark, SyncRun } from '../src/db/models/index.js';
import { dispatchDueReminders, dispatchStartingSoon } from '../src/jobs/scheduler.js';
import { resetFreshnessCache } from '../src/services/events.js';

useDb();
const DAY = 86_400_000;

async function mk(over: Record<string, unknown>) {
  const now = Date.now();
  return CtfEvent.create({ ctftimeId: Math.floor(Math.random() * 1e9), title: 'T', start: new Date(now + DAY), finish: new Date(now + 2 * DAY), onsite: false, ctftimeUrl: 'https://ctftime.org/event/1/', contentHash: 'h', lastSyncedAt: new Date(), ...over });
}

describe('event discovery with real recorded data', () => {
  beforeEach(seedRealEvents);

  it('lists upcoming events sorted by start with sync freshness metadata', async () => {
    const r = await api().get('/v1/events?status=upcoming&limit=50');
    expect(r.status).toBe(200);
    const items = r.body.items;
    // fixtures were recorded in the past, so recency-based status may differ; assert invariants instead of counts
    for (const e of items) expect(e.status).toBe('upcoming');
    const starts = items.map((e: any) => +new Date(e.start));
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(r.body.sync.lastSuccessAt).toBeTruthy(); expect(r.body.sync.stale).toBe(false);
  });
  it('exposes unrated events as weight=null and never as 0', async () => {
    const r = await api().get('/v1/events?status=all&limit=50');
    expect(r.body.items.some((e: any) => e.weight === null)).toBe(true);
    expect(r.body.items.some((e: any) => e.weight === 0)).toBe(false);
    expect(r.body.items.some((e: any) => typeof e.weight === 'number' && e.weight > 0)).toBe(true);
  });
  it('searches by name and organizer', async () => {
    const one = (await CtfEvent.findOne({ 'organizers.0': { $exists: true } }).lean())!;
    const byName = await api().get('/v1/events').query({ status: 'all', q: one.title.slice(0, 6) });
    expect(byName.body.items.map((e: any) => e.id)).toContain(String(one._id));
    const byOrg = await api().get('/v1/events').query({ status: 'all', q: one.organizers[0]!.name });
    expect(byOrg.body.items.map((e: any) => e.id)).toContain(String(one._id));
    expect((await api().get('/v1/events').query({ status: 'all', q: 'zzzz-no-such-ctf-zzzz' })).body.items).toHaveLength(0);
  });
  it('treats regex metacharacters in search literally', async () => {
    const r = await api().get('/v1/events').query({ status: 'all', q: '.*' });
    expect(r.status).toBe(200); expect(r.body.items).toHaveLength(0);
  });
  it('filters by format, onsite/online, rating, and sorts by rating', async () => {
    const formats = (await api().get('/v1/events/formats')).body.formats as string[];
    expect(formats).toContain('Jeopardy');
    const j = (await api().get('/v1/events').query({ status: 'all', format: 'jeopardy', limit: 50 })).body.items;
    expect(j.length).toBeGreaterThan(0); expect(j.every((e: any) => e.format === 'Jeopardy')).toBe(true);
    const onsite = (await api().get('/v1/events').query({ status: 'all', onsite: 'true', limit: 50 })).body.items;
    expect(onsite.every((e: any) => e.onsite)).toBe(true);
    const online = (await api().get('/v1/events').query({ status: 'all', onsite: 'false', limit: 50 })).body.items;
    expect(online.every((e: any) => !e.onsite)).toBe(true);
    const rated = (await api().get('/v1/events').query({ status: 'all', minWeight: 50, limit: 50 })).body.items;
    expect(rated.every((e: any) => e.weight >= 50)).toBe(true);
    const top = (await api().get('/v1/events').query({ status: 'all', sort: 'weight', rated: 'true', limit: 50 })).body.items.map((e: any) => e.weight);
    expect([...top].sort((a, b) => b - a)).toEqual(top);
  });
  it('paginates with a cursor without duplicates', async () => {
    const seen = new Set<string>(); let cursor: string | null = '0'; let pages = 0;
    while (cursor !== null && pages < 20) {
      const r: any = await api().get('/v1/events').query({ status: 'all', limit: 7, cursor });
      for (const e of r.body.items) { expect(seen.has(e.id)).toBe(false); seen.add(e.id); }
      cursor = r.body.nextCursor; pages++;
    }
    expect(seen.size).toBe(await CtfEvent.countDocuments());
  });
  it('validates query params and rejects unknown ones', async () => {
    expect((await api().get('/v1/events?limit=9999')).status).toBe(400);
    expect((await api().get('/v1/events?status=bogus')).status).toBe(400);
    expect((await api().get('/v1/events?evil=1')).status).toBe(400);
  });
  it('returns details, 404 for unknown and 400 for malformed ids', async () => {
    const e = (await CtfEvent.findOne().lean())!;
    const r = await api().get(`/v1/events/${e._id}`);
    expect(r.status).toBe(200); expect(r.body.item.ctftimeUrl).toBe(e.ctftimeUrl); expect(r.body.item.start).toBeTruthy();
    expect((await api().get('/v1/events/64b000000000000000000000')).status).toBe(404);
    expect((await api().get('/v1/events/not-an-id')).status).toBe(400);
  });
});

describe('status buckets & ranges (controlled timestamps)', () => {
  it('classifies live / upcoming / completed correctly and filters week/month', async () => {
    const now = Date.now();
    await mk({ title: 'LIVE', start: new Date(now - DAY), finish: new Date(now + DAY) });
    await mk({ title: 'SOON', start: new Date(now + 2 * DAY), finish: new Date(now + 3 * DAY) });
    await mk({ title: 'FAR', start: new Date(now + 200 * DAY), finish: new Date(now + 201 * DAY) });
    await mk({ title: 'DONE', start: new Date(now - 5 * DAY), finish: new Date(now - 4 * DAY) });
    const titles = async (q: string) => (await api().get(`/v1/events?${q}`)).body.items.map((e: any) => e.title);
    expect(await titles('status=live')).toEqual(['LIVE']);
    expect(await titles('status=upcoming')).toEqual(['SOON', 'FAR']);
    expect(await titles('status=completed')).toEqual(['DONE']);
    expect(await titles('status=all&range=week')).toEqual(['LIVE', 'SOON']);
    expect((await api().get('/v1/events?status=live')).body.items[0].status).toBe('live');
  });
  it('flags data as stale when the last successful sync is old', async () => {
    await SyncRun.create({ kind: 'manual', startedAt: new Date(Date.now() - 5 * 3600_000), finishedAt: new Date(Date.now() - 5 * 3600_000), ok: true });
    resetFreshnessCache();
    expect((await api().get('/v1/events')).body.sync.stale).toBe(true);
  });
  it('reports stale with no successful sync at all', async () => {
    expect((await api().get('/v1/events')).body.sync).toMatchObject({ stale: true, lastSuccessAt: null });
  });
});

describe('bookmarks, participation, reminders, calendar, conflicts', () => {
  it('bookmark is idempotent, listed, and removable; flags appear when authenticated', async () => {
    const e = await mk({ title: 'BM' }); const s = await signup();
    expect((await api().post(`/v1/events/${e._id}/bookmark`).set(s.auth)).status).toBe(201);
    expect((await api().post(`/v1/events/${e._id}/bookmark`).set(s.auth)).status).toBe(200);
    expect(await Bookmark.countDocuments({ user: s.id })).toBe(1);
    expect((await api().get('/v1/me/bookmarks/events').set(s.auth)).body.items.map((x: any) => x.title)).toEqual(['BM']);
    expect((await api().get(`/v1/events/${e._id}`).set(s.auth)).body.item.bookmarked).toBe(true);
    expect((await api().get(`/v1/events/${e._id}`)).body.item.bookmarked).toBeUndefined();
    await api().delete(`/v1/events/${e._id}/bookmark`).set(s.auth);
    expect(await Bookmark.countDocuments()).toBe(0);
    expect((await api().post(`/v1/events/${e._id}/bookmark`)).status).toBe(401);
  });
  it('detects schedule conflicts between saved events', async () => {
    const now = Date.now(); const s = await signup();
    const a = await mk({ title: 'A', start: new Date(now + DAY), finish: new Date(now + 3 * DAY) });
    const b = await mk({ title: 'B', start: new Date(now + 2 * DAY), finish: new Date(now + 4 * DAY) });
    const c = await mk({ title: 'C', start: new Date(now + 10 * DAY), finish: new Date(now + 11 * DAY) });
    await api().post(`/v1/events/${a._id}/bookmark`).set(s.auth);
    const r = await api().post(`/v1/events/${b._id}/bookmark`).set(s.auth);
    expect(r.body.conflicts.map((x: any) => x.title)).toEqual(['A']);
    expect((await api().post(`/v1/events/${c._id}/bookmark`).set(s.auth)).body.conflicts).toEqual([]);
    const cal = await api().get('/v1/events/calendar').query({ from: new Date(now).toISOString(), to: new Date(now + 30 * DAY).toISOString() }).set(s.auth);
    expect(cal.body.conflicts).toEqual([[String(a._id), String(b._id)]]);
    expect((await api().get('/v1/events/calendar').query({ from: new Date(now).toISOString(), to: new Date(now + 30 * DAY).toISOString(), savedOnly: 'true' }).set(s.auth)).body.items).toHaveLength(3);
  });
  it('calendar enforces a bounded range', async () => {
    const q = { from: new Date().toISOString(), to: new Date(Date.now() + 400 * DAY).toISOString() };
    expect((await api().get('/v1/events/calendar').query(q)).status).toBe(400);
  });
  it('reminders are stored in UTC relative to start, replaceable, and bookmark the event', async () => {
    const s = await signup(); const e = await mk({ title: 'R' });
    const r = await api().put(`/v1/events/${e._id}/reminders`).set(s.auth).send({ minutesBefore: [60, 1440] });
    expect(r.body.reminders).toEqual([60, 1440]);
    const rows = await Reminder.find({ user: s.id }).lean();
    expect(rows.map((x) => +x.fireAt).sort()).toEqual([+e.start - 1440 * 60000, +e.start - 60 * 60000].sort());
    expect(await Bookmark.countDocuments({ user: s.id })).toBe(1);
    await api().put(`/v1/events/${e._id}/reminders`).set(s.auth).send({ minutesBefore: [15] });
    expect((await Reminder.find({ user: s.id }).lean()).map((x) => x.minutesBefore)).toEqual([15]);
    const done = await mk({ title: 'old', start: new Date(Date.now() - 3 * DAY), finish: new Date(Date.now() - 2 * DAY) });
    expect((await api().put(`/v1/events/${done._id}/reminders`).set(s.auth).send({ minutesBefore: [15] })).status).toBe(400);
    expect((await api().put(`/v1/events/${e._id}/reminders`).set(s.auth).send({ minutesBefore: [0] })).status).toBe(400);
  });
  it('dispatches due reminders exactly once as notifications and skips finished events', async () => {
    const s = await signup(); const e = await mk({ title: 'Fire', start: new Date(Date.now() + 30 * 60_000) });
    await api().put(`/v1/events/${e._id}/reminders`).set(s.auth).send({ minutesBefore: [60] });
    expect(await dispatchDueReminders()).toBe(1);
    expect(await dispatchDueReminders()).toBe(0);
    const n = await Notification.find({ user: s.id }).lean();
    expect(n).toHaveLength(1); expect(n[0]!.body).toMatch(/Fire starts in (29|30) minutes/);
    const list = await api().get('/v1/notifications').set(s.auth);
    expect(list.body.unread).toBe(1);
    await api().post('/v1/notifications/read-all').set(s.auth);
    expect((await api().get('/v1/notifications/unread-count').set(s.auth)).body.unread).toBe(0);
    const old = await mk({ title: 'Gone', start: new Date(Date.now() - 3 * DAY), finish: new Date(Date.now() - 2 * DAY) });
    await Reminder.create({ user: s.id, event: old._id, minutesBefore: 5, fireAt: new Date(Date.now() - 1000) });
    expect(await dispatchDueReminders()).toBe(0);
    expect((await Reminder.findOne({ event: old._id }))!.status).toBe('skipped');
  });
  it('respects notification preferences', async () => {
    const s = await signup(); const e = await mk({ title: 'Quiet', start: new Date(Date.now() + 30 * 60_000) });
    await api().patch('/v1/me').set(s.auth).send({ notificationPrefs: { reminders: false } });
    await api().put(`/v1/events/${e._id}/reminders`).set(s.auth).send({ minutesBefore: [60] });
    await dispatchDueReminders();
    expect(await Notification.countDocuments({ user: s.id })).toBe(0);
  });
  it('sends one "starting soon" notice per saved event', async () => {
    const s = await signup(); const e = await mk({ title: 'Soon', start: new Date(Date.now() + 10 * 60_000) });
    await api().post(`/v1/events/${e._id}/bookmark`).set(s.auth);
    expect(await dispatchStartingSoon()).toBe(1); expect(await dispatchStartingSoon()).toBe(0);
  });
  it('participation is user-reported, validated, and drives stats/achievements', async () => {
    const s = await signup(); const future = await mk({ title: 'Fut' });
    const past = await mk({ title: 'Past', start: new Date(Date.now() - 3 * DAY), finish: new Date(Date.now() - 2 * DAY) });
    expect((await api().put(`/v1/events/${future._id}/participation`).set(s.auth).send({ status: 'participated' })).status).toBe(400);
    expect((await api().put(`/v1/events/${future._id}/participation`).set(s.auth).send({ status: 'planning' })).status).toBe(200);
    const r = await api().put(`/v1/events/${past._id}/participation`).set(s.auth).send({ status: 'participated', teamName: 'Alpha', placement: 12 });
    expect(r.body.participation.source).toBe('user-reported');
    await api().post(`/v1/events/${future._id}/bookmark`).set(s.auth);
    const st = (await api().get('/v1/me/stats').set(s.auth)).body;
    expect(st.stats).toMatchObject({ participated: 1, savedEvents: 1 });
    expect(st.achievements.filter((a: any) => a.unlockedAt).map((a: any) => a.key).sort()).toEqual(['first_bookmark', 'first_participation']);
    expect(st.provenance).toBe('system-verified');
  });
  it('recommends events from saved-event history with an honest reason', async () => {
    const s = await signup();
    const org = [{ id: 77, name: 'OrgX' }];
    const seed = await mk({ title: 'Seed', organizers: org, format: 'Jeopardy' });
    await mk({ title: 'Match', organizers: org, format: 'Jeopardy', start: new Date(Date.now() + 5 * DAY) });
    await mk({ title: 'Other', organizers: [{ id: 1, name: 'Z' }], format: 'Attack-Defense', start: new Date(Date.now() + 5 * DAY) });
    await api().post(`/v1/events/${seed._id}/bookmark`).set(s.auth);
    const r = await api().get('/v1/events/recommended').set(s.auth);
    expect(r.body.items[0].title).toBe('Match'); expect(r.body.items[0].reason).toMatch(/organizer/i);
    expect(r.body.items.map((x: any) => x.title)).not.toContain('Seed');
  });
});
void fixture;
