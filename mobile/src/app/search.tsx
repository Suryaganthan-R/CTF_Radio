import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { CtfEvent, Post, Team, Writeup } from '@/lib/types';
import { C, CATEGORY_META } from '@/theme/colors';
import { EmptyState, ErrorState, Glass, Press, Screen, SectionHeader, Skeleton, Tag } from '@/components/ui';
import { Header } from '@/components/Header';
import { SearchInput, useDebounced } from '@/components/SearchInput';
import { EventCard } from '@/components/EventCard';
import { useNow } from '@/hooks/useNow';

export default function SearchScreen() {
  const [q, setQ] = useState(''); const dq = useDebounced(q.trim(), 300); const now = useNow(30_000);
  const r = useQuery({ queryKey: ['search', dq], enabled: dq.length >= 2, queryFn: ({ signal }) => api<{ events: CtfEvent[]; teams: Pick<Team, 'id' | 'name' | 'memberCount' | 'categories'>[]; writeups: Writeup[]; posts: Post[] }>('/search', { query: { q: dq }, signal }) });
  const d = r.data; const empty = d && !d.events.length && !d.teams.length && !d.writeups.length && !d.posts.length;
  return (
    <Screen>
      <Header title="Search" />
      <View style={{ paddingHorizontal: 16 }}><SearchInput value={q} onChangeText={setQ} placeholder="CTFs, organizers, teams, writeups…" autoFocus /></View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {dq.length < 2 ? <EmptyState icon="search-outline" title="Search everything" body="Type at least 2 characters to search events, teams, writeups and discussions." /> : r.isLoading ? <><Skeleton h={90} r={20} /><Skeleton h={90} r={20} /></> : r.error ? <ErrorState error={r.error} onRetry={() => void r.refetch()} /> : empty ? <EmptyState title={`Nothing found for "${dq}"`} body="Check the spelling or try a broader term." /> : d ? (
          <>
            {d.events.length ? <View style={{ gap: 10 }}><SectionHeader title="CTF Events" icon="flag" />{d.events.map((e, i) => <EventCard key={e.id} e={e} now={now} index={i} compact />)}</View> : null}
            {d.teams.length ? <View style={{ gap: 10 }}><SectionHeader title="Teams" icon="people" />{d.teams.map((t) => <Press key={t.id} onPress={() => router.push({ pathname: '/teams/[id]', params: { id: t.id } })}><Glass style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text style={{ flex: 1, color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 18 }}>{t.name}</Text>{t.categories.slice(0, 2).map((c) => <Tag key={c} label={CATEGORY_META[c].label} color={CATEGORY_META[c].color} />)}<Text style={{ color: C.mute, fontSize: 12 }}>{t.memberCount} members</Text></Glass></Press>)}</View> : null}
            {d.writeups.length ? <View style={{ gap: 10 }}><SectionHeader title="Writeups" icon="document-text" />{d.writeups.map((w) => <Press key={w.id} onPress={() => router.push({ pathname: '/writeups/[id]', params: { id: w.id } })}><Glass style={{ padding: 14, gap: 4 }}><Text numberOfLines={1} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 17 }}>{w.title}</Text><Text style={{ color: C.mute, fontSize: 12, fontFamily: 'Inter_400Regular' }}>{w.ctfName} · {CATEGORY_META[w.category].label} · {w.difficulty}</Text></Glass></Press>)}</View> : null}
            {d.posts.length ? <View style={{ gap: 10 }}><SectionHeader title="Discussions" icon="chatbubbles" />{d.posts.map((p) => <Press key={p.id} onPress={() => router.push({ pathname: '/community/post/[id]', params: { id: p.id } })}><Glass style={{ padding: 14, gap: 4 }}><Text numberOfLines={1} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 17 }}>{p.title}</Text><Text numberOfLines={2} style={{ color: C.mute, fontSize: 13, fontFamily: 'Inter_400Regular' }}>{p.body}</Text></Glass></Press>)}</View> : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
