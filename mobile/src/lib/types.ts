import type { CategoryKey } from '@/theme/colors';

export type EventStatus = 'upcoming' | 'live' | 'completed';
export interface SyncMeta { lastSuccessAt: string | null; lastAttemptAt: string | null; lastError: string | null; stale: boolean }
export interface CtfEvent {
  id: string; ctftimeId: number; title: string; description: string; start: string; finish: string; status: EventStatus;
  format: string | null; onsite: boolean; location: string | null; organizers: { id: number; name: string }[];
  url: string | null; ctftimeUrl: string; logo: string | null; weight: number | null; participants: number | null;
  restrictions: string | null; prizes: string | null; liveFeed: string | null; lastSyncedAt: string;
  bookmarked?: boolean; reminders?: number[]; participation?: 'planning' | 'participated' | null; reason?: string;
}
export interface Paged<T> { items: T[]; nextCursor: string | null }
export interface EventPage extends Paged<CtfEvent> { total: number; sync: SyncMeta }
export interface Me {
  id: string; email: string; username: string; role: 'user' | 'moderator' | 'admin'; avatarUrl: string | null; bio: string;
  country: string | null; organization: string | null; interests: string[]; categories: CategoryKey[]; publicProfile: boolean;
  timezone: string | null; hasPassword?: boolean; createdAt: string; defaultReminderMinutes: number[];
  notificationPrefs: Record<'reminders' | 'startingSoon' | 'savedEventUpdates' | 'teamInvites' | 'recruitment' | 'community' | 'announcements', boolean>;
}
export interface Session { accessToken: string; refreshToken: string; expiresIn: number }
export interface PublicUser { id: string; username: string; avatarUrl: string | null }
export interface Team {
  id: string; name: string; description: string; categories: CategoryKey[]; availability: string | null; country: string | null;
  organization: string | null; maxMembers: number; memberCount: number; recruiting: boolean; owner: PublicUser | string; createdAt: string;
  membership: { role?: string; status?: string } | null; contact?: string | null; logoUrl: string | null;
}
export interface Member { userId: string; username: string; avatarUrl: string | null; categories: CategoryKey[]; role: 'owner' | 'admin' | 'member'; status: 'active' | 'invited' | 'requested' }
export interface RecruitPost { id: string; kind: 'team_hiring' | 'player_seeking'; title: string; body: string; skills: CategoryKey[]; availability: string | null; status: string; createdAt: string; author: PublicUser | null; team: { id: string; name: string; memberCount: number; maxMembers: number } | null }
export interface Post { id: string; kind: string; title: string; body: string; tags: string[]; likeCount: number; commentCount: number; liked: boolean; author: PublicUser | null; createdAt: string }
export interface Comment { id: string; body: string; author: PublicUser | null; createdAt: string }
export interface Writeup {
  id: string; title: string; ctfName: string; eventId: string | null; challenge: string | null; category: CategoryKey; difficulty: 'beginner' | 'intermediate' | 'advanced' | 'insane';
  tags: string[]; externalUrl: string | null; likeCount: number; commentCount: number; liked: boolean; bookmarked: boolean; author: PublicUser | null; createdAt: string; excerpt?: string; body?: string;
}
export interface AppNotification { id: string; type: string; title: string; body: string; data: Record<string, string>; readAt: string | null; createdAt: string }
export interface Stats { savedEvents: number; participated: number; writeups: number; teams: number; posts: number; comments: number; currentStreak: number; longestStreak: number }
export interface AchievementT { key: string; title: string; description: string; icon: string; unlockedAt: string | null }
export interface MyStats { stats: Stats; achievements: AchievementT[]; activity: { _id: string; n: number }[]; provenance: string }
export interface Announcement { id: string; title: string; body: string; createdAt: string }

export interface TeamResultT {
  id: string; eventId: string | null; eventTitle: string; eventDate: string; place: number | null; totalTeams: number | null; score: number | null; ratingPoints: number | null;
  solved: number | null; totalChallenges: number | null; categories: { category: CategoryKey; solved: number }[]; notes: string; players: PublicUser[]; createdAt: string;
}
export interface TeamAnalytics {
  summary: {
    events: number; withPlace: number; bestPlace: number | null; bestEvent: { title: string; date: string; place: number; totalTeams: number | null } | null; avgPlace: number | null; medianPlace: number | null;
    podiums: number; top10: number; top10Percent: number | null; avgPercentile: number | null; totalScore: number; totalSolved: number; ratingPoints: number; firstEvent: string | null; lastEvent: string | null;
  };
  trend: { direction: 'improving' | 'declining' | 'steady' | null; delta: number | null };
  timeline: { id: string; eventTitle: string; date: string; place: number | null; totalTeams: number | null; percentile: number | null; score: number | null; ratingPoints: number | null; solved: number | null; totalChallenges: number | null }[];
  byYear: { year: number; events: number; bestPlace: number | null; avgPlace: number | null; ratingPoints: number; podiums: number }[];
  categories: { category: CategoryKey; solved: number; events: number }[];
  strongestCategory: CategoryKey | null; weakestCategory: CategoryKey | null;
  players: (PublicUser & { events: number })[];
}
