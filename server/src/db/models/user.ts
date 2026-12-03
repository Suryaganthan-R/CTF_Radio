import { Schema, model, type InferSchemaType } from 'mongoose';
import { CATEGORIES, ROLES } from '../constants.js';

const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 24, match: /^[A-Za-z0-9_]+$/ },
  usernameLower: { type: String, required: true, unique: true, index: true },
  passwordHash: { type: String, select: false },
  // Legacy/Google accounts default to verified; password sign-ups are created unverified when email delivery is configured.
  emailVerified: { type: Boolean, default: true },
  googleId: { type: String, unique: true, sparse: true },
  role: { type: String, enum: ROLES, default: 'user', index: true },
  status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  avatarUrl: { type: String, maxlength: 500, default: null },
  bio: { type: String, maxlength: 280, default: '' },
  country: { type: String, maxlength: 2, default: null },
  organization: { type: String, maxlength: 80, default: null },
  interests: { type: [{ type: String, maxlength: 30 }], default: [], validate: (v: string[]) => v.length <= 12 },
  categories: { type: [{ type: String, enum: CATEGORIES }], default: [] },
  publicProfile: { type: Boolean, default: true },
  timezone: { type: String, default: null },
  notificationPrefs: {
    reminders: { type: Boolean, default: true },
    startingSoon: { type: Boolean, default: true },
    savedEventUpdates: { type: Boolean, default: true },
    teamInvites: { type: Boolean, default: true },
    recruitment: { type: Boolean, default: true },
    community: { type: Boolean, default: true },
    announcements: { type: Boolean, default: true },
  },
  defaultReminderMinutes: { type: [Number], default: [60] },
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true });

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: import('mongoose').Types.ObjectId };
export const User = model('User', userSchema, 'users');
