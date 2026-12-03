import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { C } from '@/theme/colors';
import { Avatar, EmptyState, ErrorState, EventSkeletonList, FadeUp, Glass, Icon, Press, Screen, SectionHeader, Skeleton, Waveform } from '@/components/ui';
import { EventCard } from '@/components/EventCard';
import { SyncBadge } from '@/components/Feedback';
import { FeaturedHero, HScroll, MiniEvent, QuickAction, StatTile } from '@/components/HomeParts';
import { useAnnouncements, useEventList, useFeatured, usePosts, useRecommended, useSaved, useStats, useUnread } from '@/hooks/queries';
import { useNow } from '@/hooks/useNow';
import { useMe } from '@/store/auth';
import { timeAgo } from '@/lib/time';
import * as H from '@/lib/haptics';

export default function Home() {
  const me = useMe(); const qc = useQueryClient(); const now = useNow(1000);
  const featured = useFeatured(); const live = useEventList({ status: 'live' }); const upcoming = useEventList({ status: 'upcoming', sort: 'start' });
  const saved = useSaved(); const rec = useRecommended(); const stats = useStats(); const posts = usePosts({ limit: 3 }); const unread = useUnread(); const ann = useAnnouncements();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => { setRefreshing(true); H.tap(); await qc.invalidateQueries(); setRefreshing(false); H.success(); }, [qc]);
  const soon = useMemo(() => upcoming.events.filter((e) => +new Date(e.start) - now < 72 * 3600_000 && +new Date(e.start) > now).slice(0, 4), [upcoming.events, now]);
  const sync = live.sync ?? upcoming.sync ?? featured.data?.sync;
  const s = stats.data?.stats;
  const postItems = posts.data?.pages[0]?.items ?? [];
  const hour = new Date().getHours(); const greet = hour < 5 ? 'Late night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 16 }} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.purple} colors={[C.purple]} progressBackgroundColor={C.surface} />}>
        <FadeUp>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Press onPress={() => router.push('/(tabs)/profile')} accessibilityLabel="Profile"><Avatar name={me?.username ?? '?'} uri={me?.avatarUrl} size={46} /></Press>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 24 }}>{greet}, {me?.username ?? 'hacker'} 👋</Text>
              <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>Ready for your next CTF?</Text>
            </View>
            <Press onPress={() => router.push('/notifications')} accessibilityLabel={`Notifications, ${unread.data?.unread ?? 0} unread`} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}>
              <Icon name="notifications-outline" size={22} color={C.soft} />
              {unread.data?.unread ? <View style={{ position: 'absolute', top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><Text style={{ color: '#fff', fontSize: 10, fontFamily: 'Inter_600SemiBold' }}>{unread.data.unread > 9 ? '9+' : unread.data.unread}</Text></View> : null}
            </Press>
          </View>
        </FadeUp>

        <FadeUp i={1}>
          <Press onPress={() => router.push('/search')} haptic={false} accessibilityLabel="Search CTFs, teams, writeups">
            <Glass style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16 }}><Icon name="search" size={19} color={C.purple} /><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 15 }}>Search CTFs, teams, writeups…</Text></Glass>
          </Press>
        </FadeUp>

        {sync ? <SyncBadge sync={sync} /> : null}
        {ann.data?.items[0] ? <FadeUp i={1}><Glass style={{ padding: 12, flexDirection: 'row', gap: 10, borderColor: 'rgba(56,189,248,0.5)' }}><Icon name="megaphone-outline" size={20} color={C.blue} /><View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 16 }}>{ann.data.items[0].title}</Text><Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{ann.data.items[0].body}</Text></View></Glass></FadeUp> : null}

        <FadeUp i={2} style={{ flexDirection: 'row', gap: 10 }}>
          <QuickAction icon="radio-outline" label="Live" color={C.red} onPress={() => router.push({ pathname: '/(tabs)/explore', params: { status: 'live' } })} badge={live.total || undefined} />
          <QuickAction icon="rocket-outline" label="Upcoming" color={C.green} onPress={() => router.push({ pathname: '/(tabs)/explore', params: { status: 'upcoming' } })} />
          <QuickAction icon="calendar-outline" label="Calendar" color={C.blue} onPress={() => router.push('/(tabs)/calendar')} />
          <QuickAction icon="people-outline" label="Teams" color={C.purple} onPress={() => router.push('/teams')} />
        </FadeUp>

        {featured.isLoading ? <Skeleton h={250} r={24} /> : featured.data?.item ? <FadeUp i={3}><FeaturedHero e={featured.data.item} now={now} /></FadeUp> : featured.error ? <ErrorState error={featured.error} onRetry={() => void featured.refetch()} /> : <EmptyState icon="planet-outline" title="No events synced yet" body="Events appear after the first CTFtime synchronization completes." />}

        <View>
          <SectionHeader title="Live Now" icon="radio" accent={C.green} action={live.events.length ? 'View all' : undefined} onAction={() => router.push({ pathname: '/(tabs)/explore', params: { status: 'live' } })} />
          {live.isLoading ? <EventSkeletonList n={1} /> : live.events.length ? <View style={{ gap: 12 }}>{live.events.slice(0, 3).map((e, i) => <EventCard key={e.id} e={e} now={now} index={i} compact />)}</View> : <Glass style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Waveform active={false} bars={7} height={20} color={C.mute} /><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 14, flex: 1 }}>No competitions are live right now.</Text></Glass>}
        </View>

        {soon.length ? (
          <View><SectionHeader title="Starting Soon" icon="timer-outline" accent={C.amber} action="See all" onAction={() => router.push({ pathname: '/(tabs)/explore', params: { status: 'upcoming' } })} />
            <HScroll>{soon.map((e) => <MiniEvent key={e.id} e={e} now={now} />)}</HScroll></View>
        ) : null}

        <View>
          <SectionHeader title="Upcoming" icon="rocket" accent={C.blue} action="Explore" onAction={() => router.push('/(tabs)/explore')} />
          {upcoming.isLoading ? <EventSkeletonList n={3} /> : upcoming.error ? <ErrorState error={upcoming.error} onRetry={() => void upcoming.refetch()} /> : upcoming.events.length ? <View style={{ gap: 12 }}>{upcoming.events.slice(0, 4).map((e, i) => <EventCard key={e.id} e={e} now={now} index={i} />)}</View> : <EmptyState icon="calendar-clear-outline" title="Nothing upcoming" body="No upcoming CTFs in the synchronized window." />}
        </View>

        <View>
          <SectionHeader title="Saved Events" icon="star" accent={C.lime} action={saved.data?.items.length ? 'All saved' : undefined} onAction={() => router.push('/saved')} />
          {saved.data?.items.length ? <HScroll>{saved.data.items.slice(0, 8).map((e) => <MiniEvent key={e.id} e={e} now={now} />)}</HScroll> : <Glass style={{ padding: 16 }}><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 14 }}>Swipe an event card right (or tap ★) to save it here.</Text></Glass>}
        </View>

        <View>
          <SectionHeader title="Recommended" icon="sparkles" accent={C.pink} />
          {rec.data?.items.length ? <HScroll>{rec.data.items.map((e) => <MiniEvent key={e.id} e={e} now={now} />)}</HScroll> : rec.isLoading ? <Skeleton h={110} r={20} /> : <Glass style={{ padding: 16 }}><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 14 }}>Recommendations are based on the events you save and play. Save a few to get started.</Text></Glass>}
        </View>

        <View>
          <SectionHeader title="Your Activity" icon="pulse" accent={C.green} />
          {stats.isLoading ? <Skeleton h={120} r={20} /> : s ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <StatTile label="Saved CTFs" value={s.savedEvents} color={C.lime} icon="star" /><StatTile label="Participated" value={s.participated} color={C.green} icon="flag" />
            <StatTile label="Writeups" value={s.writeups} color={C.blue} icon="document-text" /><StatTile label="Day streak" value={s.currentStreak} color={C.pink} icon="flame" /></View> : null}
          <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11, marginTop: 6 }}>System-verified from your activity in CTF Radio.</Text>
        </View>

        <View>
          <SectionHeader title="Community" icon="chatbubbles" accent={C.purple} action="Open" onAction={() => router.push('/(tabs)/community')} />
          {postItems.length ? <View style={{ gap: 10 }}>{postItems.map((p) => (
            <Press key={p.id} onPress={() => router.push({ pathname: '/community/post/[id]', params: { id: p.id } })}><Glass style={{ padding: 14, gap: 4 }}>
              <Text numberOfLines={1} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 17 }}>{p.title}</Text>
              <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{p.author?.username ?? 'deleted'} · {timeAgo(p.createdAt)} · ♥ {p.likeCount} · 💬 {p.commentCount}</Text></Glass></Press>))}</View> : <Glass style={{ padding: 16 }}><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 14 }}>No community posts yet. Start the first discussion.</Text></Glass>}
          <Press onPress={() => router.push('/teams')} style={{ marginTop: 12 }}><Glass glow={C.purple} style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(168,85,247,0.2)', alignItems: 'center', justifyContent: 'center' }}><Icon name="people" size={24} color={C.purple} /></View>
            <View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 18 }}>Team Finder</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>Find teammates or recruit for your squad</Text></View><Icon name="chevron-forward" size={20} color={C.mute} />
          </Glass></Press>
        </View>
      </ScrollView>
    </Screen>
  );
}
