import { Types } from 'mongoose';
import { Achievement, UserActivity, Bookmark, Participation, Writeup, TeamMember, CommunityPost, Comment } from '../db/models/index.js';
import { notifyUser } from './notify.js';

export interface AchievementDef { key: string; title: string; description: string; icon: string; check: (s: Stats) => boolean }
export interface Stats { bookmarks: number; participated: number; writeups: number; teams: number; posts: number; comments: number; streakDays: number }

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: 'first_bookmark', title: 'Signal Found', description: 'Bookmark your first CTF', icon: 'bookmark', check: (s) => s.bookmarks >= 1 },
  { key: 'collector_10', title: 'Frequency Collector', description: 'Bookmark 10 CTFs', icon: 'albums', check: (s) => s.bookmarks >= 10 },
  { key: 'first_participation', title: 'On Air', description: 'Mark your first competition as participated', icon: 'radio', check: (s) => s.participated >= 1 },
  { key: 'veteran_5', title: 'Veteran', description: 'Participate in 5 competitions', icon: 'shield', check: (s) => s.participated >= 5 },
  { key: 'first_writeup', title: 'Scribe', description: 'Publish your first writeup', icon: 'document-text', check: (s) => s.writeups >= 1 },
  { key: 'writer_5', title: 'Chronicler', description: 'Publish 5 writeups', icon: 'library', check: (s) => s.writeups >= 5 },
  { key: 'team_player', title: 'Team Player', description: 'Join a team', icon: 'people', check: (s) => s.teams >= 1 },
  { key: 'community_voice', title: 'Community Voice', description: 'Publish 3 posts or comments', icon: 'chatbubbles', check: (s) => s.posts + s.comments >= 3 },
  { key: 'streak_7', title: 'Seven-Day Streak', description: 'Be active on 7 consecutive days', icon: 'flame', check: (s) => s.streakDays >= 7 },
];

export async function computeStreak(userId: string | Types.ObjectId): Promise<{ current: number; longest: number }> {
  const rows = await UserActivity.aggregate<{ _id: string }>([
    { $match: { user: new Types.ObjectId(String(userId)) } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$at' } } } },
    { $sort: { _id: -1 } },
  ]);
  const days = rows.map((r) => r._id);
  if (!days.length) return { current: 0, longest: 0 };
  const day = (s: string) => Date.parse(s + 'T00:00:00Z') / 86_400_000;
  let longest = 1, run = 1;
  for (let i = 1; i < days.length; i++) { run = day(days[i - 1]!) - day(days[i]!) === 1 ? run + 1 : 1; longest = Math.max(longest, run); }
  const today = Math.floor(Date.now() / 86_400_000);
  let current = 0;
  if (today - day(days[0]!) <= 1) { current = 1; for (let i = 1; i < days.length; i++) { if (day(days[i - 1]!) - day(days[i]!) === 1) current++; else break; } }
  return { current, longest };
}

export async function computeStats(userId: string | Types.ObjectId): Promise<Stats> {
  const u = new Types.ObjectId(String(userId));
  const [bookmarks, participated, writeups, teams, posts, comments, streak] = await Promise.all([
    Bookmark.countDocuments({ user: u, targetType: 'event' }),
    Participation.countDocuments({ user: u, status: 'participated' }),
    Writeup.countDocuments({ author: u, status: 'visible' }),
    TeamMember.countDocuments({ user: u, status: 'active' }),
    CommunityPost.countDocuments({ author: u, status: 'visible' }),
    Comment.countDocuments({ author: u, status: 'visible' }),
    computeStreak(u),
  ]);
  return { bookmarks, participated, writeups, teams, posts, comments, streakDays: streak.current };
}

/** Record verifiable activity and unlock any newly earned achievements. */
export async function recordActivity(userId: string | Types.ObjectId, type: 'bookmark' | 'participation' | 'writeup' | 'team_join' | 'post' | 'comment' | 'learning', refId?: string | Types.ObjectId) {
  await UserActivity.create({ user: userId, type, refId: refId ?? null });
  const stats = await computeStats(userId);
  const have = new Set((await Achievement.find({ user: userId }, { key: 1 }).lean()).map((a) => a.key));
  for (const def of ACHIEVEMENTS) {
    if (have.has(def.key) || !def.check(stats)) continue;
    try {
      await Achievement.create({ user: userId, key: def.key });
      await notifyUser(userId, 'community', `Achievement unlocked: ${def.title}`, def.description, { achievement: def.key });
    } catch { /* duplicate from a concurrent request: already unlocked */ }
  }
}
