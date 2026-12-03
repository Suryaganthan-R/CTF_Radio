import cron from 'node-cron';
import { CtfEvent, Reminder, Bookmark, Notification } from '../db/models/index.js';
import { logger } from '../lib/logger.js';
import { runSync, syncStatus } from '../services/ctftime/sync.js';
import { notifyUser, checkReceipts } from '../services/notify.js';
import { resetFreshnessCache } from '../services/events.js';

const fmt = (m: number) => (m % 1440 === 0 ? `${m / 1440} day${m === 1440 ? '' : 's'}` : m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'}` : `${m} minutes`);

export async function dispatchDueReminders(now = new Date()) {
  let sent = 0;
  for (;;) {
    // Atomic claim: concurrent workers can never double-send.
    const r = await Reminder.findOneAndUpdate({ status: 'pending', fireAt: { $lte: now } }, { status: 'sent', sentAt: now }, { sort: { fireAt: 1 } });
    if (!r) break;
    const ev = await CtfEvent.findById(r.event, { title: 1, start: 1, finish: 1 }).lean();
    if (!ev || +ev.finish < +now) { await Reminder.updateOne({ _id: r._id }, { status: 'skipped' }); continue; }
    const live = +ev.start <= +now;
    const body = live ? `${ev.title} is live now.` : `${ev.title} starts in ${fmt(Math.max(1, Math.round((+ev.start - +now) / 60_000)))}.`;
    try { await notifyUser(r.user, 'reminders', live ? 'CTF is live' : 'CTF reminder', body, { eventId: String(ev._id) }); sent++; }
    catch (e) { await Reminder.updateOne({ _id: r._id }, { status: 'failed' }); logger.error({ err: String(e) }, 'reminder dispatch failed'); }
  }
  return sent;
}

/** Notify users who saved an event when it begins within the next 15 minutes (once per user+event). */
export async function dispatchStartingSoon(now = new Date()) {
  const soon = await CtfEvent.find({ start: { $gt: now, $lte: new Date(+now + 15 * 60_000) } }, { title: 1 }).lean();
  let sent = 0;
  for (const ev of soon) {
    const marks = await Bookmark.find({ targetType: 'event', targetId: ev._id }, { user: 1 }).lean();
    for (const m of marks) {
      const dup = await Notification.exists({ user: m.user, type: 'startingSoon', 'data.eventId': String(ev._id) });
      if (dup) continue;
      await notifyUser(m.user, 'startingSoon', 'Starting soon', `${ev.title} begins in under 15 minutes.`, { eventId: String(ev._id) });
      sent++;
    }
  }
  return sent;
}

const safe = (name: string, fn: () => Promise<unknown>) => () => { fn().catch((e) => logger.error({ job: name, err: String(e) }, 'job failed')); };

export function startScheduler(opts: { sync: boolean }) {
  const tasks = [
    cron.schedule('* * * * *', safe('reminders', async () => { await dispatchDueReminders(); await dispatchStartingSoon(); })),
    cron.schedule('*/15 * * * *', safe('receipts', checkReceipts)),
  ];
  if (opts.sync) {
    const syncJob = (kind: 'upcoming' | 'running' | 'past') => safe(`sync-${kind}`, async () => { await runSync(kind); resetFreshnessCache(); });
    tasks.push(cron.schedule('*/10 * * * *', syncJob('running')), cron.schedule('7,37 * * * *', syncJob('upcoming')), cron.schedule('23 3 * * *', syncJob('past')));
    // Boot catch-up: if we have no recent successful sync, run immediately instead of waiting for the next tick.
    void syncStatus().then(async (s) => {
      if (s.stale) { logger.info('data stale at boot; syncing now'); await runSync('manual'); await runSync('past'); resetFreshnessCache(); }
    }).catch((e) => logger.error({ err: String(e) }, 'boot sync failed'));
  }
  return () => tasks.forEach((t) => t.stop());
}
