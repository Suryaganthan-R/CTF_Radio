import { Expo, type ExpoPushMessage } from 'expo-server-sdk';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { User, Notification, DeviceToken } from '../db/models/index.js';

export type PrefKey = 'reminders' | 'startingSoon' | 'savedEventUpdates' | 'teamInvites' | 'recruitment' | 'community' | 'announcements';
const expo = new Expo({ accessToken: env.EXPO_ACCESS_TOKEN || undefined });

/** Stores an in-app notification (always) and pushes to the user's devices (if the preference allows). */
export async function notifyUser(userId: string | Types.ObjectId, pref: PrefKey, title: string, body: string, data: Record<string, unknown> = {}) {
  const user = await User.findById(userId, { notificationPrefs: 1, status: 1 }).lean();
  if (!user || user.status !== 'active') return null;
  const allowed = user.notificationPrefs?.[pref] !== false;
  if (!allowed) return null;
  const doc = await Notification.create({ user: userId, type: pref, title, body, data });
  const tokens = (await DeviceToken.find({ user: userId }, { token: 1 }).lean()).map((t) => t.token);
  if (!tokens.length) return doc;
  const messages: ExpoPushMessage[] = tokens.filter((t) => Expo.isExpoPushToken(t)).map((to) => ({ to, title, body, data: { ...data, notificationId: String(doc._id), type: pref }, sound: 'default', channelId: 'default' }));
  const badTokens = tokens.filter((t) => !Expo.isExpoPushToken(t));
  if (badTokens.length) await DeviceToken.deleteMany({ token: { $in: badTokens } });
  if (!messages.length) return doc;
  try {
    const tickets: { id: string; token: string }[] = [];
    for (const chunk of expo.chunkPushNotifications(messages)) {
      const res = await expo.sendPushNotificationsAsync(chunk);
      res.forEach((t, i) => {
        const to = String((chunk[i] as ExpoPushMessage).to);
        if (t.status === 'ok') tickets.push({ id: t.id, token: to });
        else if (t.details?.error === 'DeviceNotRegistered') void DeviceToken.deleteOne({ token: to });
        else logger.warn({ error: t.details?.error }, 'push ticket error');
      });
    }
    doc.pushStatus = tickets.length ? 'sent' : 'failed';
    doc.set("pushTickets", tickets);
    await doc.save();
  } catch (e) {
    logger.error({ err: String(e) }, 'push send failed');
    doc.pushStatus = 'failed';
    await doc.save();
  }
  return doc;
}

export async function notifyUsers(userIds: string[], pref: PrefKey, title: string, body: string, data: Record<string, unknown> = {}) {
  for (const id of userIds) await notifyUser(id, pref, title, body, data).catch((e) => logger.error({ err: String(e) }, 'notify failed'));
}

/** Expo receipts (available ~15min after send): remove tokens Apple/Google report as unregistered. */
export async function checkReceipts() {
  const cutoff = new Date(Date.now() - 15 * 60_000);
  const docs = await Notification.find({ pushStatus: 'sent', receiptsCheckedAt: null, createdAt: { $lte: cutoff }, 'pushTickets.0': { $exists: true } }).limit(200);
  for (const d of docs) {
    const ids = d.pushTickets.map((t) => t.id!).filter(Boolean);
    try {
      for (const chunk of expo.chunkPushNotificationReceiptIds(ids)) {
        const receipts = await expo.getPushNotificationReceiptsAsync(chunk);
        for (const [id, r] of Object.entries(receipts)) {
          if (r.status === 'error' && r.details?.error === 'DeviceNotRegistered') {
            const tok = d.pushTickets.find((t) => t.id === id)?.token;
            if (tok) await DeviceToken.deleteOne({ token: tok });
          }
        }
      }
      d.receiptsCheckedAt = new Date();
      await d.save();
    } catch (e) { logger.warn({ err: String(e) }, 'receipt check failed'); }
  }
}
