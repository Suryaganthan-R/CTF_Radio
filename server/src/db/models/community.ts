import { Schema, model, Types } from 'mongoose';
import { CATEGORIES, DIFFICULTIES } from '../constants.js';

const statusEnum = ['visible', 'hidden', 'removed'];

const postSchema = new Schema({
  author: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  kind: { type: String, enum: ['discussion', 'question', 'announcement'], default: 'discussion' },
  title: { type: String, required: true, maxlength: 140 },
  body: { type: String, required: true, maxlength: 5000 },
  tags: { type: [{ type: String, maxlength: 24 }], default: [], validate: (v: string[]) => v.length <= 6 },
  likeCount: { type: Number, default: 0 },
  commentCount: { type: Number, default: 0 },
  status: { type: String, enum: statusEnum, default: 'visible' },
}, { timestamps: true });
postSchema.index({ status: 1, createdAt: -1 });
postSchema.index({ title: 'text', body: 'text', tags: 'text' });
export const CommunityPost = model('CommunityPost', postSchema, 'community_posts');

const commentSchema = new Schema({
  targetType: { type: String, enum: ['post', 'writeup'], required: true },
  targetId: { type: Types.ObjectId, required: true },
  author: { type: Types.ObjectId, ref: 'User', required: true },
  body: { type: String, required: true, maxlength: 1500 },
  status: { type: String, enum: statusEnum, default: 'visible' },
}, { timestamps: true });
commentSchema.index({ targetType: 1, targetId: 1, createdAt: 1 });
export const Comment = model('Comment', commentSchema, 'comments');

const writeupSchema = new Schema({
  author: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, maxlength: 140 },
  ctfName: { type: String, required: true, maxlength: 120 },
  event: { type: Types.ObjectId, ref: 'CtfEvent', default: null },
  challenge: { type: String, maxlength: 120, default: null },
  category: { type: String, enum: CATEGORIES, required: true },
  difficulty: { type: String, enum: DIFFICULTIES, required: true },
  body: { type: String, required: true, maxlength: 40000 },       // author-written markdown
  externalUrl: { type: String, maxlength: 500, default: null },    // reference only; content is never scraped
  tags: { type: [{ type: String, maxlength: 24 }], default: [], validate: (v: string[]) => v.length <= 8 },
  likeCount: { type: Number, default: 0 },
  commentCount: { type: Number, default: 0 },
  status: { type: String, enum: statusEnum, default: 'visible' },
}, { timestamps: true });
writeupSchema.index({ status: 1, createdAt: -1 });
writeupSchema.index({ category: 1, difficulty: 1, createdAt: -1 });
writeupSchema.index({ title: 'text', ctfName: 'text', challenge: 'text', tags: 'text' });
export const Writeup = model('Writeup', writeupSchema, 'writeups');

const reactionSchema = new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true },
  targetType: { type: String, enum: ['post', 'writeup'], required: true },
  targetId: { type: Types.ObjectId, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
reactionSchema.index({ user: 1, targetType: 1, targetId: 1 }, { unique: true });
reactionSchema.index({ targetType: 1, targetId: 1 });
export const Reaction = model('Reaction', reactionSchema, 'reactions');

const reportSchema = new Schema({
  reporter: { type: Types.ObjectId, ref: 'User', required: true },
  targetType: { type: String, enum: ['post', 'comment', 'writeup', 'recruitment', 'user', 'team'], required: true },
  targetId: { type: Types.ObjectId, required: true },
  reason: { type: String, enum: ['spam', 'abuse', 'copyright', 'illegal', 'other'], required: true },
  details: { type: String, maxlength: 500, default: '' },
  status: { type: String, enum: ['open', 'actioned', 'dismissed'], default: 'open' },
  resolvedBy: { type: Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });
reportSchema.index({ reporter: 1, targetType: 1, targetId: 1 }, { unique: true });
reportSchema.index({ status: 1, createdAt: -1 });
export const Report = model('Report', reportSchema, 'reports');
