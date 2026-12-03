export type EventStatus = 'upcoming' | 'live' | 'completed';
export const eventStatus = (e: { start: Date; finish: Date }, now = Date.now()): EventStatus => (+e.start > now ? 'upcoming' : +e.finish >= now ? 'live' : 'completed');

type Lean = Record<string, any>;
export function serializeEvent(e: Lean, flags?: { bookmarked?: boolean; reminders?: number[]; participation?: string | null }) {
  return {
    id: String(e._id), ctftimeId: e.ctftimeId, title: e.title, description: e.description,
    start: e.start, finish: e.finish, status: eventStatus({ start: e.start, finish: e.finish }),
    format: e.format, onsite: e.onsite, location: e.location, organizers: e.organizers ?? [],
    url: e.url, ctftimeUrl: e.ctftimeUrl, logo: e.logo,
    weight: e.weight,                 // null => unrated/unavailable (never a fabricated 0)
    participants: e.participants,     // CTFtime registered/interested teams count
    restrictions: e.restrictions, prizes: e.prizes, liveFeed: e.liveFeed,
    lastSyncedAt: e.lastSyncedAt,
    ...(flags ? { bookmarked: !!flags.bookmarked, reminders: flags.reminders ?? [], participation: flags.participation ?? null } : {}),
  };
}

export const serializePublicUser = (u: Lean) => ({ id: String(u._id), username: u.username, avatarUrl: u.avatarUrl ?? null });
export function serializeMe(u: Lean) {
  return {
    id: String(u._id), email: u.email, username: u.username, role: u.role, avatarUrl: u.avatarUrl ?? null, bio: u.bio, country: u.country,
    organization: u.organization, interests: u.interests, categories: u.categories, publicProfile: u.publicProfile, timezone: u.timezone,
    notificationPrefs: u.notificationPrefs, defaultReminderMinutes: u.defaultReminderMinutes, hasPassword: undefined as boolean | undefined, createdAt: u.createdAt,
  };
}
