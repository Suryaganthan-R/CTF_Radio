import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient, type InfiniteData } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type * as T from '@/lib/types';
import { toast } from '@/store/toast';
import * as H from '@/lib/haptics';

type Q = Record<string, string | number | boolean | undefined | null>;

function useInfinite<I>(key: unknown[], path: string, query: Q = {}, enabled = true, auth = true) {
  return useInfiniteQuery({
    queryKey: key, enabled, initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => api<T.Paged<I> & Record<string, unknown>>(path, { query: { ...query, cursor: pageParam }, signal, auth }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
export const flat = <I,>(d: InfiniteData<{ items: I[] }> | undefined) => d?.pages.flatMap((p) => p.items) ?? [];

// ---------- events ----------
export interface EventFilters { status?: string; range?: string; q?: string; onsite?: boolean; format?: string; minWeight?: number; sort?: string; rated?: boolean; from?: string; to?: string }
export const useEventList = (f: EventFilters, enabled = true) => {
  const query = useInfiniteQuery({
    queryKey: ['events', f], enabled, initialPageParam: '0',
    queryFn: ({ pageParam, signal }) => api<T.EventPage>('/events', { query: { ...(f as Q), limit: 20, cursor: pageParam }, signal }),
    getNextPageParam: (l) => l.nextCursor ?? undefined,
  });
  return { ...query, events: flat<T.CtfEvent>(query.data), sync: query.data?.pages[0]?.sync, total: query.data?.pages[0]?.total };
};
export const useEvent = (id: string) => useQuery({ queryKey: ['event', id], queryFn: ({ signal }) => api<{ item: T.CtfEvent; conflicts: { id: string; title: string; start: string; finish: string }[]; sync: T.SyncMeta }>(`/events/${id}`, { signal }) });
export const useFeatured = () => useQuery({ queryKey: ['featured'], queryFn: ({ signal }) => api<{ item: T.CtfEvent | null; sync: T.SyncMeta }>('/events/featured', { signal }) });
export const useRecommended = () => useQuery({ queryKey: ['recommended'], queryFn: ({ signal }) => api<{ items: T.CtfEvent[]; sync: T.SyncMeta }>('/events/recommended', { query: { limit: 8 }, signal }) });
export const useFormats = () => useQuery({ queryKey: ['formats'], staleTime: 3600_000, queryFn: () => api<{ formats: string[] }>('/events/formats') });
export const useCalendarRange = (from: Date, to: Date) => useQuery({
  queryKey: ['calendar', from.toISOString(), to.toISOString()],
  queryFn: ({ signal }) => api<{ items: T.CtfEvent[]; conflicts: [string, string][]; sync: T.SyncMeta }>('/events/calendar', { query: { from: from.toISOString(), to: to.toISOString() }, signal }),
});
export const useSaved = () => useQuery({ queryKey: ['saved'], queryFn: ({ signal }) => api<{ items: T.CtfEvent[] }>('/me/bookmarks/events', { signal }) });
export const useAnnouncements = () => useQuery({ queryKey: ['announcements'], queryFn: () => api<{ items: T.Announcement[] }>('/announcements', { auth: false }) });

/** Applies a patch to an event everywhere it is cached (lists, detail, featured, calendar, recommended). */
function patchEvent(qc: QueryClient, id: string, patch: Partial<T.CtfEvent>) {
  const fix = (e: T.CtfEvent) => (e.id === id ? { ...e, ...patch } : e);
  qc.setQueriesData<InfiniteData<T.EventPage>>({ queryKey: ['events'] }, (d) => d && { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map(fix) })) });
  qc.setQueriesData<{ item: T.CtfEvent }>({ queryKey: ['event', id] }, (d) => d && { ...d, item: fix(d.item) });
  qc.setQueriesData<{ item: T.CtfEvent | null }>({ queryKey: ['featured'] }, (d) => d && { ...d, item: d.item ? fix(d.item) : null });
  qc.setQueriesData<{ items: T.CtfEvent[] }>({ queryKey: ['recommended'] }, (d) => d && { ...d, items: d.items.map(fix) });
  qc.setQueriesData<{ items: T.CtfEvent[] }>({ queryKey: ['calendar'] }, (d) => d && { ...d, items: d.items.map(fix) });
}
export function useBookmark() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => on ? api<{ conflicts: { id: string; title: string }[] }>(`/events/${id}/bookmark`, { method: 'POST' }) : api(`/events/${id}/bookmark`, { method: 'DELETE' }),
    onMutate: async ({ id, on }) => { H.thud(); patchEvent(qc, id, { bookmarked: on }); },
    onSuccess: (r, { on }) => {
      const c = (r as { conflicts?: { title: string }[] }).conflicts;
      if (on && c?.length) { H.warn(); toast.info(`Saved. Overlaps with ${c.map((x) => x.title).join(', ')}`); } else toast.success(on ? 'Saved to your list' : 'Removed from saved');
    },
    onError: (e, { id, on }) => { patchEvent(qc, id, { bookmarked: !on }); toast.error((e as Error).message); },
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['saved'] }); void qc.invalidateQueries({ queryKey: ['stats'] }); void qc.invalidateQueries({ queryKey: ['calendar'] }); },
  });
}
export function useSetReminders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, minutes }: { id: string; minutes: number[] }) => api<{ reminders: number[] }>(`/events/${id}/reminders`, { method: 'PUT', body: { minutesBefore: minutes } }),
    onSuccess: (r, { id }) => { patchEvent(qc, id, { reminders: r.reminders, bookmarked: r.reminders.length ? true : undefined }); H.success(); toast.success(r.reminders.length ? 'Reminders set' : 'Reminders cleared'); void qc.invalidateQueries({ queryKey: ['saved'] }); void qc.invalidateQueries({ queryKey: ['myReminders'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
}
export function useParticipation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { status: 'planning' | 'participated'; teamName?: string | null; placement?: number | null } | null }) =>
      body ? api(`/events/${id}/participation`, { method: 'PUT', body }) : api(`/events/${id}/participation`, { method: 'DELETE' }),
    onSuccess: (_r, { id, body }) => { patchEvent(qc, id, { participation: body?.status ?? null }); H.success(); void qc.invalidateQueries({ queryKey: ['stats'] }); void qc.invalidateQueries({ queryKey: ['participations'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
}

// ---------- profile / stats / notifications ----------
export const useStats = () => useQuery({ queryKey: ['stats'], queryFn: ({ signal }) => api<T.MyStats>('/me/stats', { signal }) });
export const useMyParticipations = () => useQuery({ queryKey: ['participations'], queryFn: () => api<{ items: { id: string; status: string; teamName: string | null; placement: number | null; event: { id: string; title: string; start: string; logo: string | null } }[] }>('/me/participations') });
export const usePublicProfile = (username: string) => useQuery({ queryKey: ['profile', username], queryFn: () => api<{ profile: Record<string, any>; stats: Record<string, number>; achievements: { key: string; title: string; icon: string }[]; teams: { id: string; name: string; memberCount: number; role: string }[]; writeups: { id: string; title: string; ctfName: string; category: T.Writeup['category'] }[]; provenance: Record<string, string> }>(`/users/${username}`) });
export const useNotifications = () => useInfinite<T.AppNotification>(['notifications'], '/notifications');
export const useUnread = () => useQuery({ queryKey: ['unread'], refetchInterval: 60_000, queryFn: () => api<{ unread: number }>('/notifications/unread-count') });

// ---------- teams ----------
export const useTeams = (q: Q) => useInfinite<T.Team>(['teams', q], '/teams', q);
export const useTeam = (id: string) => useQuery({ queryKey: ['team', id], queryFn: () => api<{ team: T.Team }>(`/teams/${id}`) });
export const useTeamMembers = (id: string) => useQuery({ queryKey: ['team', id, 'members'], queryFn: () => api<{ items: T.Member[] }>(`/teams/${id}/members`) });
export const useTeamAnalytics = (id: string) => useQuery({ queryKey: ['team', id, 'analytics'], queryFn: ({ signal }) => api<{ analytics: T.TeamAnalytics; provenance: string }>(`/teams/${id}/analytics`, { signal }) });
export const useTeamResults = (id: string) => useQuery({ queryKey: ['team', id, 'results'], queryFn: ({ signal }) => api<{ items: T.TeamResultT[] }>(`/teams/${id}/results`, { signal }) });
export const useMyTeams = () => useQuery({ queryKey: ['myTeams'], queryFn: () => api<{ items: T.Team[] }>('/teams/mine') });
export const useInvitations = () => useQuery({ queryKey: ['invitations'], queryFn: () => api<{ items: { teamId: string; team: string; memberCount: number; invitedBy: string | null }[] }>('/teams/invitations') });
export const useRecruitment = (q: Q) => useInfinite<T.RecruitPost>(['recruitment', q], '/recruitment', q);

// ---------- community ----------
export const usePosts = (q: Q) => useInfinite<T.Post>(['posts', q], '/community/posts', q);
export const usePost = (id: string) => useQuery({ queryKey: ['post', id], queryFn: () => api<{ post: T.Post }>(`/community/posts/${id}`) });
export const useComments = (base: string, id: string) => useInfinite<T.Comment>(['comments', base, id], `${base}/${id}/comments`);
export const useWriteups = (q: Q) => useInfinite<T.Writeup>(['writeups', q], '/writeups', q);
export const useWriteup = (id: string) => useQuery({ queryKey: ['writeup', id], queryFn: () => api<{ writeup: T.Writeup; related: { id: string; title: string; ctfName: string; category: T.Writeup['category']; difficulty: string }[] }>(`/writeups/${id}`) });
export const useSavedWriteups = () => useQuery({ queryKey: ['savedWriteups'], queryFn: () => api<{ items: T.Writeup[] }>('/me/bookmarks/writeups') });

/** Optimistic like toggle for posts and writeups across every cached list/detail. */
export function useLike(kind: 'post' | 'writeup') {
  const qc = useQueryClient();
  const base = kind === 'post' ? '/community/posts' : '/writeups';
  const apply = (id: string, on: boolean) => {
    const fix = <X extends { id: string; liked: boolean; likeCount: number }>(x: X) => (x.id === id ? { ...x, liked: on, likeCount: Math.max(0, x.likeCount + (on === x.liked ? 0 : on ? 1 : -1)) } : x);
    qc.setQueriesData<InfiniteData<{ items: { id: string; liked: boolean; likeCount: number }[] }>>({ queryKey: [kind === 'post' ? 'posts' : 'writeups'] }, (d) => d && { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map(fix) })) });
    qc.setQueriesData<Record<string, any>>({ queryKey: [kind] }, (d) => d && (d[kind] ? { ...d, [kind]: fix(d[kind]) } : d));
  };
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => api(`${base}/${id}/like`, { method: on ? 'PUT' : 'DELETE' }),
    onMutate: ({ id, on }) => { H.tap(); apply(id, on); },
    onError: (e, { id, on }) => { apply(id, !on); toast.error((e as Error).message); },
  });
}

export const useUsersSearch = (q: string) => useQuery({ queryKey: ['userSearch', q], enabled: q.length >= 2, queryFn: () => api<{ items: T.PublicUser[] }>('/users', { query: { q } }) });
