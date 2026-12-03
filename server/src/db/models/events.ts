import { Schema, model, Types } from 'mongoose';

const eventSchema = new Schema({
  ctftimeId: { type: Number, required: true, unique: true },
  ctfId: { type: Number, default: null },
  title: { type: String, required: true, maxlength: 300 },
  description: { type: String, default: '' },
  start: { type: Date, required: true, index: true },
  finish: { type: Date, required: true, index: true },
  format: { type: String, default: null },       // null = CTFtime did not supply one
  formatId: { type: Number, default: null },
  onsite: { type: Boolean, required: true },
  location: { type: String, default: null },     // null = not provided
  organizers: { type: [{ id: Number, name: String, _id: false }], default: [] },
  url: { type: String, default: null },
  ctftimeUrl: { type: String, required: true },
  logo: { type: String, default: null },
  weight: { type: Number, default: null },       // null = unrated / unavailable (CTFtime reports 0.00 for unrated)
  participants: { type: Number, default: null },
  restrictions: { type: String, default: null },
  prizes: { type: String, default: null },
  liveFeed: { type: String, default: null },
  contentHash: { type: String, required: true },
  firstSeenAt: { type: Date, default: Date.now },
  lastChangedAt: { type: Date, default: Date.now },
  lastSyncedAt: { type: Date, required: true, index: true },
}, { timestamps: true });
eventSchema.index({ title: 'text', 'organizers.name': 'text' }, { weights: { title: 5, 'organizers.name': 3 } });
eventSchema.index({ onsite: 1, start: 1 });
eventSchema.index({ weight: -1, start: 1 });
export const CtfEvent = model('CtfEvent', eventSchema, 'ctf_events');

const bookmarkSchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true },
  targetType: { type: String, enum: ['event', 'writeup'], required: true },
  targetId: { type: Types.ObjectId, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
bookmarkSchema.index({ user: 1, targetType: 1, targetId: 1 }, { unique: true });
bookmarkSchema.index({ user: 1, targetType: 1, createdAt: -1 });
export const Bookmark = model('Bookmark', bookmarkSchema, 'bookmarks');

const reminderSchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true },
  event: { type: Types.ObjectId, ref: 'CtfEvent', required: true },
  minutesBefore: { type: Number, required: true, min: 1, max: 60 * 24 * 14 },
  fireAt: { type: Date, required: true },
  status: { type: String, enum: ['pending', 'sent', 'skipped', 'failed'], default: 'pending' },
  sentAt: { type: Date, default: null },
}, { timestamps: true });
reminderSchema.index({ user: 1, event: 1, minutesBefore: 1 }, { unique: true });
reminderSchema.index({ status: 1, fireAt: 1 });
export const Reminder = model('Reminder', reminderSchema, 'reminders');

const participationSchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true },
  event: { type: Types.ObjectId, ref: 'CtfEvent', required: true },
  status: { type: String, enum: ['planning', 'participated'], required: true },
  teamName: { type: String, maxlength: 60, default: null },    // user-reported
  placement: { type: Number, min: 1, default: null },          // user-reported
}, { timestamps: true });
participationSchema.index({ user: 1, event: 1 }, { unique: true });
export const Participation = model('Participation', participationSchema, 'participations');

const syncRunSchema = new Schema({
  kind: { type: String, enum: ['upcoming', 'running', 'past', 'manual'], required: true },
  startedAt: { type: Date, required: true },
  finishedAt: { type: Date, default: null },
  ok: { type: Boolean, default: false },
  fetched: { type: Number, default: 0 },
  inserted: { type: Number, default: 0 },
  updated: { type: Number, default: 0 },
  unchanged: { type: Number, default: 0 },
  invalid: { type: Number, default: 0 },
  attempts: { type: Number, default: 0 },
  error: { type: String, default: null },
}, { timestamps: false });
syncRunSchema.index({ startedAt: -1 });
syncRunSchema.index({ startedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });
export const SyncRun = model('SyncRun', syncRunSchema, 'sync_runs');
