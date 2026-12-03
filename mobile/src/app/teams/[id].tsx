import React, { useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { C, CATEGORY_META } from '@/theme/colors';
import { Avatar, ErrorState, Field, Glass, Icon, NeonButton, Press, Screen, SectionHeader, Skeleton, Tag } from '@/components/ui';
import { Header } from '@/components/Header';
import { Sheet } from '@/components/Sheet';
import { TeamLogo } from '@/components/Photo';
import { MoreMenu } from '@/components/Social';
import { useTeam, useTeamMembers, useUsersSearch } from '@/hooks/queries';
import { useDebounced } from '@/components/SearchInput';
import { useMe } from '@/store/auth';
import { toast } from '@/store/toast';
import * as H from '@/lib/haptics';

export default function TeamDetail() {
  const { id } = useLocalSearchParams<{ id: string }>(); const me = useMe(); const qc = useQueryClient();
  const q = useTeam(id); const mem = useTeamMembers(id); const t = q.data?.team; const status = t?.membership?.status; const role = t?.membership?.role;
  const isMgr = status === 'active' && (role === 'owner' || role === 'admin'); const isOwner = role === 'owner' && status === 'active';
  const [invite, setInvite] = useState(false); const [uq, setUq] = useState(''); const dq = useDebounced(uq.trim(), 300); const found = useUsersSearch(dq); const [busy, setBusy] = useState<string | null>(null);
  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => { setBusy(key); try { await fn(); H.success(); toast.success(ok); await qc.invalidateQueries(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); } };
  const post = (p: string, b?: object) => () => api(p, { method: 'POST', body: b });
  return (
    <Screen>
      <Header title="Team" right={t ? [{ icon: 'share-outline', label: 'Share', onPress: () => void Share.share({ message: `Join ${t.name} on CTF Radio!` }) }] : undefined} />
      {q.isLoading ? <View style={{ padding: 16, gap: 12 }}><Skeleton h={140} r={20} /><Skeleton h={200} r={20} /></View> : q.error || !t ? <ErrorState error={q.error ?? new Error('Team not found')} onRetry={() => void q.refetch()} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 80 }}>
          <Glass glow={C.purple} style={{ padding: 18, gap: 12, alignItems: 'center' }}>
            <TeamLogo name={t.name} uri={t.logoUrl} size={84} />
            <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 30 }}>{t.name}</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}><Tag label={`${t.memberCount}/${t.maxMembers} members`} color={C.blue} icon="people-outline" />{t.recruiting ? <Tag label="Recruiting" color={C.lime} /> : <Tag label="Not recruiting" color={C.mute} />}{t.organization ? <Tag label={t.organization} color={C.amber} icon="school-outline" /> : null}{t.country ? <Tag label={t.country} color={C.mute} /> : null}</View>
            {t.description ? <Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21, textAlign: 'center' }}>{t.description}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>{t.categories.map((c) => <Tag key={c} label={CATEGORY_META[c].full} color={CATEGORY_META[c].color} />)}</View>
            {t.availability ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>🕒 {t.availability}</Text> : null}
            {status === 'active' && t.contact ? <Glass style={{ padding: 10, alignSelf: 'stretch' }}><Text selectable style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13, textAlign: 'center' }}>Contact: {t.contact}</Text></Glass> : null}
          </Glass>

          <View style={{ gap: 10 }}>
            {!status ? <NeonButton label={t.recruiting ? 'Request to join' : 'Not recruiting'} icon="enter-outline" variant="lime" disabled={!t.recruiting} loading={busy === 'join'} onPress={() => void act('join', post(`/teams/${id}/join`), 'Request sent')} /> : null}
            {status === 'requested' ? <Glass style={{ padding: 12 }}><Text style={{ color: C.amber, fontFamily: 'Inter_600SemiBold', textAlign: 'center' }}>Your join request is pending approval</Text></Glass> : null}
            {status === 'invited' ? <View style={{ flexDirection: 'row', gap: 10 }}><NeonButton label="Decline" variant="ghost" style={{ flex: 1 }} onPress={() => void act('dec', post(`/teams/${id}/invitations/decline`), 'Declined')} /><NeonButton label="Accept invite" variant="lime" style={{ flex: 1 }} onPress={() => void act('acc', post(`/teams/${id}/invitations/accept`), 'Joined the team')} /></View> : null}
            <NeonButton label="Team analytics & history" icon="stats-chart-outline" onPress={() => router.push({ pathname: '/teams/analytics/[id]', params: { id } })} />
            {isMgr ? <NeonButton label="Edit team" icon="create-outline" variant="ghost" onPress={() => router.push({ pathname: '/teams/edit/[id]', params: { id } })} /> : null}
            {isMgr ? <View style={{ flexDirection: 'row', gap: 10 }}><NeonButton label="Invite player" icon="person-add-outline" style={{ flex: 1 }} onPress={() => setInvite(true)} /><NeonButton label="Recruit" icon="megaphone-outline" variant="ghost" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/recruitment/new', params: { teamId: id } })} /></View> : null}
            {status === 'active' && !isOwner ? <NeonButton label="Leave team" icon="exit-outline" variant="danger" small loading={busy === 'leave'} onPress={() => void act('leave', post(`/teams/${id}/leave`), 'You left the team')} /> : null}
            {isOwner ? <NeonButton label="Delete team" icon="trash-outline" variant="danger" small loading={busy === 'del'} onPress={() => void act('del', () => api(`/teams/${id}`, { method: 'DELETE' }), 'Team deleted').then(() => router.back())} /> : null}
          </View>

          <View>
            <SectionHeader title="Members" icon="people" accent={C.green} />
            {mem.isLoading ? <Skeleton h={60} r={16} /> : (mem.data?.items ?? []).map((m) => (
              <Glass key={m.userId} style={{ padding: 12, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Press onPress={() => router.push({ pathname: '/profile/[username]', params: { username: m.username } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <Avatar name={m.username} uri={m.avatarUrl} size={40} />
                  <View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{m.username}{m.userId === me?.id ? ' (you)' : ''}</Text><View style={{ flexDirection: 'row', gap: 4, marginTop: 3 }}>{m.categories.slice(0, 3).map((c) => <Tag key={c} label={CATEGORY_META[c].label} color={CATEGORY_META[c].color} />)}</View></View>
                </Press>
                {m.status !== 'active' ? <Tag label={m.status} color={m.status === 'requested' ? C.amber : C.blue} /> : <Tag label={m.role === 'owner' ? 'captain' : m.role} color={m.role === 'owner' ? C.lime : m.role === 'admin' ? C.purple : C.mute} />}
                {isMgr && m.status === 'requested' ? <Press onPress={() => void act('ap' + m.userId, post(`/teams/${id}/members/${m.userId}/approve`), `${m.username} approved`)} accessibilityLabel="Approve"><Icon name="checkmark-circle" size={28} color={C.green} /></Press> : null}
                {isMgr && m.role !== 'owner' && m.userId !== me?.id ? <Press onPress={() => void act('rm' + m.userId, () => api(`/teams/${id}/members/${m.userId}`, { method: 'DELETE' }), 'Removed')} accessibilityLabel="Remove member"><Icon name="close-circle" size={26} color={C.red} /></Press> : null}
              </Glass>))}
          </View>
          <View style={{ alignItems: 'center' }}><MoreMenu targetType="team" targetId={id} ownerId={typeof t.owner === 'string' ? t.owner : t.owner.id} /></View>
        </ScrollView>
      )}
      <Sheet visible={invite} onClose={() => setInvite(false)}>
        <View style={{ gap: 12 }}>
          <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 24 }}>Invite a player</Text>
          <Field value={uq} onChangeText={setUq} placeholder="Search username…" autoCapitalize="none" icon="search" />
          {(found.data?.items ?? []).map((u) => (
            <Press key={u.id} onPress={() => void act('inv' + u.id, post(`/teams/${id}/invite`, { username: u.username }), `Invited ${u.username}`).then(() => setInvite(false))}><Glass style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar name={u.username} uri={u.avatarUrl} size={34} /><Text style={{ flex: 1, color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{u.username}</Text><Icon name="send-outline" size={18} color={C.purple} /></Glass></Press>))}
          {dq.length >= 2 && !found.isLoading && !found.data?.items.length ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', textAlign: 'center' }}>No players found</Text> : null}
        </View>
      </Sheet>
    </Screen>
  );
}
