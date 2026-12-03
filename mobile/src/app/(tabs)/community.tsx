import React, { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { C } from '@/theme/colors';
import { Chip, EmptyState, ErrorState, Glass, Icon, NeonButton, Press, Screen, Skeleton } from '@/components/ui';
import { Header } from '@/components/Header';
import { PostCard, RecruitCard, WriteupCard } from '@/components/Social';
import { WriteupFilters, WriteupResults, useWriteupFilters } from '@/components/WriteupList';
import { SearchInput, useDebounced } from '@/components/SearchInput';
import { Sheet } from '@/components/Sheet';
import { flat, usePosts, useRecruitment, useWriteups } from '@/hooks/queries';
import type { Post, RecruitPost, Writeup } from '@/lib/types';

type Tab = 'all' | 'writeups' | 'discussions' | 'recruitment';
export default function Community() {
  const [tab, setTab] = useState<Tab>('all'); const [q, setQ] = useState(''); const dq = useDebounced(q.trim()); const [fab, setFab] = useState(false); const [ref, setRef] = useState(false);
  const posts = usePosts({ q: dq || undefined, limit: 15 }); const recruit = useRecruitment({ q: dq || undefined, limit: 15 }); const allWriteups = useWriteups({ q: dq || undefined, limit: 8 });
  const wf = useWriteupFilters();
  const postItems = flat<Post>(posts.data); const rec = flat<RecruitPost>(recruit.data); const wu = flat<Writeup>(allWriteups.data);
  const merged = [...postItems.map((p) => ({ t: 'p' as const, at: +new Date(p.createdAt), p })), ...wu.map((w) => ({ t: 'w' as const, at: +new Date(w.createdAt), w }))].sort((a, b) => b.at - a.at);
  const refresh = async () => { setRef(true); await Promise.all([posts.refetch(), recruit.refetch(), allWriteups.refetch(), wf.query.refetch()]); setRef(false); };
  const more = () => { if (tab === 'discussions' && posts.hasNextPage) void posts.fetchNextPage(); if (tab === 'recruitment' && recruit.hasNextPage) void recruit.fetchNextPage(); if (tab === 'writeups' && wf.query.hasNextPage) void wf.query.fetchNextPage(); if (tab === 'all') { if (posts.hasNextPage) void posts.fetchNextPage(); if (allWriteups.hasNextPage) void allWriteups.fetchNextPage(); } };
  const loading = tab === 'discussions' ? posts.isLoading : tab === 'recruitment' ? recruit.isLoading : tab === 'all' ? posts.isLoading || allWriteups.isLoading : false;

  return (
    <Screen>
      <Header title="Community" back={false} right={[{ icon: 'school-outline', label: 'Learning hub', onPress: () => router.push('/writeups') }, { icon: 'people-outline', label: 'Team finder', onPress: () => router.push('/teams') }]} />
      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        {tab !== 'writeups' ? <SearchInput value={q} onChangeText={setQ} placeholder="Search the community…" /> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{([['all', 'All'], ['writeups', 'Writeups'], ['discussions', 'Discussions'], ['recruitment', 'Recruitment']] as const).map(([k, l]) => <Chip key={k} label={l} selected={tab === k} onPress={() => setTab(k)} color={C.green} />)}</ScrollView>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 150, gap: 12 }} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={ref} onRefresh={refresh} tintColor={C.purple} />}
        onScroll={({ nativeEvent: n }) => { if (n.layoutMeasurement.height + n.contentOffset.y > n.contentSize.height - 400) more(); }} scrollEventThrottle={200}>
        {tab === 'writeups' ? <><WriteupFilters f={wf} /><WriteupResults f={wf} /></> : loading ? <><Skeleton h={140} r={20} /><Skeleton h={140} r={20} /><Skeleton h={140} r={20} /></> : (
          <>
            {tab === 'all' ? (posts.error && !merged.length ? <ErrorState error={posts.error} onRetry={() => void posts.refetch()} /> : merged.length ? merged.map((m, i) => m.t === 'p' ? <PostCard key={'p' + m.p.id} p={m.p} index={i} /> : <WriteupCard key={'w' + m.w.id} w={m.w} index={i} />) : <EmptyState icon="chatbubbles-outline" title="It's quiet in here" body="Be the first to start a discussion or share a writeup." action={{ label: 'Create post', onPress: () => router.push('/community/new') }} />) : null}
            {tab === 'discussions' ? (posts.error && !postItems.length ? <ErrorState error={posts.error} onRetry={() => void posts.refetch()} /> : postItems.length ? postItems.map((p, i) => <PostCard key={p.id} p={p} index={i} />) : <EmptyState icon="chatbubbles-outline" title={dq ? 'No discussions match' : 'No discussions yet'} action={{ label: 'Start a discussion', onPress: () => router.push('/community/new') }} />) : null}
            {tab === 'recruitment' ? (recruit.error && !rec.length ? <ErrorState error={recruit.error} onRetry={() => void recruit.refetch()} /> : rec.length ? rec.map((p, i) => <RecruitCard key={p.id} p={p} index={i} />) : <EmptyState icon="people-outline" title="No recruitment posts" body="Teams and players looking for each other appear here." action={{ label: 'Post a request', onPress: () => router.push('/recruitment/new') }} />) : null}
          </>
        )}
      </ScrollView>
      <Animated.View entering={ZoomIn.delay(400).springify()} style={{ position: 'absolute', right: 20, bottom: 112 }}>
        <Press onPress={() => setFab(true)} accessibilityLabel="Create" style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: C.violet, shadowColor: C.purple, shadowOpacity: 0.9, shadowRadius: 16, elevation: 12, borderWidth: 1, borderColor: '#C4B5FD' }}><Icon name="add" size={30} color="#fff" /></Press>
      </Animated.View>
      <Sheet visible={fab} onClose={() => setFab(false)}>
        <View style={{ gap: 10 }}>
          <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 24, marginBottom: 4 }}>Create</Text>
          {([['chatbubble-ellipses-outline', 'Discussion post', '/community/new'], ['document-text-outline', 'Submit a writeup', '/writeups/new'], ['megaphone-outline', 'Recruitment post', '/recruitment/new'], ['people-outline', 'Create a team', '/teams/new']] as const).map(([icon, label, href]) => (
            <Press key={href} onPress={() => { setFab(false); setTimeout(() => router.push(href), 150); }}><Glass style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 }}><Icon name={icon} size={22} color={C.purple} /><Text style={{ flex: 1, color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{label}</Text><Icon name="chevron-forward" size={18} color={C.mute} /></Glass></Press>
          ))}
          <NeonButton label="Cancel" variant="ghost" onPress={() => setFab(false)} small />
        </View>
      </Sheet>
    </Screen>
  );
}
