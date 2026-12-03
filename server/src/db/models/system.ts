import { Schema, model, Types } from 'mongoose';

const notificationSchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true },
  type: { type: String, required: true },
  title: { type: String, required: true, maxlength: 120 },
  body: { type: String, required: true, maxlength: 400 },
  data: { type: Schema.Types.Mixed, default: {} },
  readAt: { type: Date, default: null },
  pushStatus: { type: String, enum: ['none', 'sent', 'failed'], default: 'none' },
  pushTickets: { type: [{ id: String, token: String, _id: false }], default: [] },
  receiptsCheckedAt: { type: Date, default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });
export const Notification = model('Notification', notificationSchema, 'notifications');

const deviceTokenSchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  token: { type: String, required: true, unique: true },
  platform: { type: String, enum: ['android', 'ios'], required: true },
  lastSeenAt: { type: Date, default: Date.now },
}, { timestamps: true });
export const DeviceToken = model('DeviceToken', deviceTokenSchema, 'device_tokens');

const achievementSchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true },
  key: { type: String, required: true },
  unlockedAt: { type: Date, default: Date.now },
}, { timestamps: false });
achievementSchema.index({ user: 1, key: 1 }, { unique: true });
export const Achievement = model('Achievement', achievementSchema, 'achievements');

const activitySchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['bookmark', 'participation', 'writeup', 'team_join', 'post', 'comment', 'learning'], required: true },
  refId: { type: Types.ObjectId, default: null },
  at: { type: Date, default: Date.now },
}, { timestamps: false });
activitySchema.index({ user: 1, at: -1 });
export const UserActivity = model('UserActivity', activitySchema, 'user_activity');

const refreshSchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  family: { type: String, required: true, index: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  userAgent: { type: String, maxlength: 200, default: null },
  ip: { type: String, maxlength: 64, default: null },
}, { timestamps: true });
refreshSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RefreshToken = model('RefreshToken', refreshSchema, 'refresh_tokens');

const auditSchema = new Schema({
  actor: { type: Types.ObjectId, ref: 'User', default: null },
  action: { type: String, required: true },
  targetType: { type: String, default: null },
  targetId: { type: String, default: null },
  meta: { type: Schema.Types.Mixed, default: {} },
  ip: { type: String, default: null },
  at: { type: Date, default: Date.now },
}, { timestamps: false });
auditSchema.index({ at: -1 });
auditSchema.index({ actor: 1, at: -1 });
auditSchema.index({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });
export const AuditLog = model('AuditLog', auditSchema, 'audit_logs');

const resetSchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
}, { timestamps: true });
resetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const PasswordReset = model('PasswordReset', resetSchema, 'password_resets');

const verifySchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true, unique: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
verifySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const EmailVerification = model('EmailVerification', verifySchema, 'email_verifications');

/** Uploaded profile pictures / team logos (small, re-encoded client-side). Served publicly by owner id. */
const imageSchema = new Schema({
  kind: { type: String, enum: ['user', 'team'], required: true },
  owner: { type: Types.ObjectId, required: true },
  contentType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
  data: { type: Buffer, required: true },
}, { timestamps: true });
imageSchema.index({ kind: 1, owner: 1 }, { unique: true });
export const StoredImage = model('StoredImage', imageSchema, 'images');

const announcementSchema = new Schema({
  title: { type: String, required: true, maxlength: 120 },
  body: { type: String, required: true, maxlength: 600 },
  active: { type: Boolean, default: true },
  createdBy: { type: Types.ObjectId, ref: 'User', required: true },
  pushedAt: { type: Date, default: null },
}, { timestamps: true });
announcementSchema.index({ active: 1, createdAt: -1 });
export const Announcement = model('Announcement', announcementSchema, 'announcements');

const errorLogSchema = new Schema({
  at: { type: Date, default: Date.now },
  method: String, path: String, status: Number, code: String, message: String, requestId: String,
}, { timestamps: false });
errorLogSchema.index({ at: -1 });
errorLogSchema.index({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });
export const ErrorLog = model('ErrorLog', errorLogSchema, 'error_logs');
