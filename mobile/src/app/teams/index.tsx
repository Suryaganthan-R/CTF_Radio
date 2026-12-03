import React, { useState } from 'react';
import { FlatList, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { C, CATEGORY_KEYS, CATEGORY_META } from '@/theme/colors';
import { Chip, EmptyState, ErrorState, FadeUp, Glass, Icon, NeonButton, Press, Screen, SectionHeader, Skeleton, Tag } from '@/components/ui';
import { Header } from '@/components/Header';
import { SearchInput, useDebounced } from '@/components/SearchInput';
import { RecruitCard } from '@/components/Social';
import { flat, useInvitations, useMyTeams, useRecruitment, useTeams } from '@/hooks/queries';
import type { RecruitPost, Team } from '@/lib/types';
import { api } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/store/toast';

export function TeamCard({ t, index = 0 }: { t: Team; index?: number }) {
  const status = t.membership?.status;
  return (
    <FadeUp i={index}>
      <Press onPress={() => router.push({ pathname: '/teams/[id]', params: { id: t.id } })} scale={0.985} accessibilityRole="link">
        <Glass style={{ padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(168,85,247,0.18)', borderWidth: 1, borderColor: C.purple }}><Text style={{ color: C.purple, fontFamily: 'Orbitron_700Bold', fontSize: 20 }}>{t.name.slice(0, 1).toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 20 }}>{t.name}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{t.memberCount}/{t.maxMembers} members{t.organization ? ` · ${t.organization}` : ''}</Text></View>
            {status === 'active' ? <Tag label="Member" color={C.green} icon="checkmark-circle" /> : status === 'requested' ? <Tag label="Requested" color={C.amber} /> : status === 'invited' ? <Tag label="Invited" color={C.blue} /> : t.recruiting ? <Tag label="Recruiting" color={C.lime} /> : <Tag label="Closed" color={C.mute} />}
          </View>
          {t.categories.length ? <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{t.categories.map((c) => <Tag key={c} label={CATEGORY_META[c].label} color={CATEGORY_META[c].color} />)}</View> : null}
        </Glass>
      </Press>
    </FadeUp>
  );
}

export default function TeamFinder() {
  const [tab, setTab] = useState<'teams' | 'recruitment'>('teams'); const [q, setQ] = useState(''); const dq = useDebounced(q.trim()); const [cat, setCat] = useState<string | undefined>(); const [onlyRec, setOnlyRec] = useState(false);
  const teams = useTeams({ q: dq || undefined, category: cat, recruiting: onlyRec ? 'true' : undefined, limit: 20 }); const rec = useRecruitment({ q: dq || undefined, skill: cat, limit: 20 });
  const mine = useMyTeams(); const inv = useInvitations(); const qc = useQueryClient();
  const tItems = flat<Team>(teams.data); const rItems = flat<RecruitPost>(rec.data);
  const answer = async (teamId: string, accept: boolean) => { try { await api(`/teams/${teamId}/invitations/${accept ? 'accept' : 'decline'}`, { method: 'POST' }); toast.success(accept ? 'Joined the team' : 'Invitation declined'); await qc.invalidateQueries(); } catch (e) { toast.error((e as Error).message); } };
  const active = tab === 'teams' ? teams : rec;
  return (
    <Screen>
      <Header title="Team Finder" right={[{ icon: 'add-circle-outline', label: tab === 'teams' ? 'Create team' : 'New recruitment post', onPress: () => router.push(tab === 'teams' ? '/teams/new' : '/recruitment/new') }]} />
      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}><Chip label="Teams" selected={tab === 'teams'} onPress={() => setTab('teams')} /><Chip label="Recruitment" selected={tab === 'recruitment'} onPress={() => setTab('recruitment')} color={C.lime} /></View>
        <SearchInput value={q} onChangeText={setQ} placeholder={tab === 'teams' ? 'Search teams, skills or colleges…' : 'Search recruitment posts…'} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {tab === 'teams' ? <Chip label="Recruiting only" icon="megaphone-outline" selected={onlyRec} onPress={() => setOnlyRec((v) => !v)} color={C.lime} /> : null}
          {CATEGORY_KEYS.map((k) => <Chip key={k} label={CATEGORY_META[k].label} selected={cat === k} onPress={() => setCat(cat === k ? undefined : k)} color={CATEGORY_META[k].color} />)}
        </ScrollView>
      </View>
      <FlatList
        data={tab === 'teams' ? tItems : (rItems as unknown[])} keyExtractor={(x) => (x as { id: string }).id} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 80 }}
        refreshControl={<RefreshControl refreshing={active.isRefetching} onRefresh={() => { void active.refetch(); void inv.refetch(); void mine.refetch(); }} tintColor={C.purple} />}
        onEndReached={() => { if (active.hasNextPage && !active.isFetchingNextPage) void active.fetchNextPage(); }}
        ListHeaderComponent={tab === 'teams' ? (
          <View style={{ gap: 12, marginBottom: 4 }}>
            {inv.data?.items.length ? <View><SectionHeader title="Invitations" icon="mail-unread" accent={C.blue} />{inv.data.items.map((i) => <Glass key={i.teamId} style={{ padding: 14, gap: 10, marginBottom: 8, borderColor: C.blue }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 18 }}>{i.team}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{i.invitedBy ? `Invited by @${i.invitedBy} · ` : ''}{i.memberCount} members</Text><View style={{ flexDirection: 'row', gap: 10 }}><NeonButton label="Decline" variant="ghost" small style={{ flex: 1 }} onPress={() => void answer(i.teamId, false)} /><NeonButton label="Join" variant="lime" small style={{ flex: 1 }} onPress={() => void answer(i.teamId, true)} /></View></Glass>)}</View> : null}
            {mine.data?.items.length ? <View><SectionHeader title="My teams" icon="shield-checkmark" accent={C.green} />{mine.data.items.map((t) => <View key={t.id} style={{ marginBottom: 10 }}><TeamCard t={t} /></View>)}</View> : null}
            <SectionHeader title="Discover teams" icon="compass" />
          </View>) : undefined}
        renderItem={({ item, index }) => tab === 'teams' ? <TeamCard t={item as Team} index={index} /> : <RecruitCard p={item as RecruitPost} index={index} />}
        ListEmptyComponent={active.isLoading ? <View style={{ gap: 12 }}><Skeleton h={100} r={20} /><Skeleton h={100} r={20} /></View> : active.error ? <ErrorState error={active.error} onRetry={() => void active.refetch()} /> : <EmptyState icon="people-outline" title={tab === 'teams' ? 'No teams found' : 'No recruitment posts'} body="Be the first. Create a team or post what you are looking for." action={{ label: tab === 'teams' ? 'Create a team' : 'Create a post', onPress: () => router.push(tab === 'teams' ? '/teams/new' : '/recruitment/new') }} />}
      />
      {tab === 'teams' ? <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24 }}><NeonButton label="Create Team" icon="add" variant="lime" onPress={() => router.push('/teams/new')} /></View> : null}
      <Icon name="add" size={1} color="transparent" />
    </Screen>
  );
}
