import { Schema, model, Types } from 'mongoose';
import { CATEGORIES } from '../constants.js';

const teamSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 32 },
  nameLower: { type: String, required: true, unique: true },
  description: { type: String, maxlength: 500, default: '' },
  owner: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  categories: { type: [{ type: String, enum: CATEGORIES }], default: [] },
  availability: { type: String, maxlength: 120, default: null },
  country: { type: String, maxlength: 2, default: null },
  organization: { type: String, maxlength: 80, default: null },
  contact: { type: String, maxlength: 200, default: null },
  maxMembers: { type: Number, default: 10, min: 1, max: 50 },
  memberCount: { type: Number, default: 1 },
  recruiting: { type: Boolean, default: true },
}, { timestamps: true });
teamSchema.index({ name: 'text', description: 'text', organization: 'text' });
teamSchema.index({ recruiting: 1, createdAt: -1 });
export const Team = model('Team', teamSchema, 'teams');

const memberSchema = new Schema({
  team: { type: Types.ObjectId, ref: 'Team', required: true },
  user: { type: Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['owner', 'admin', 'member'], default: 'member' },
  status: { type: String, enum: ['active', 'invited', 'requested'], required: true },
  invitedBy: { type: Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });
memberSchema.index({ team: 1, user: 1 }, { unique: true });
memberSchema.index({ user: 1, status: 1 });
export const TeamMember = model('TeamMember', memberSchema, 'team_members');

const recruitSchema = new Schema({
  team: { type: Types.ObjectId, ref: 'Team', default: null },     // null = individual looking for a team
  author: { type: Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: ['team_hiring', 'player_seeking'], required: true },
  title: { type: String, required: true, maxlength: 120 },
  body: { type: String, required: true, maxlength: 2000 },
  skills: { type: [{ type: String, enum: CATEGORIES }], default: [] },
  availability: { type: String, maxlength: 120, default: null },
  status: { type: String, enum: ['open', 'closed'], default: 'open' },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
recruitSchema.index({ status: 1, createdAt: -1 });
recruitSchema.index({ title: 'text', body: 'text' });
recruitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });
export const RecruitmentPost = model('RecruitmentPost', recruitSchema, 'recruitment_posts');
