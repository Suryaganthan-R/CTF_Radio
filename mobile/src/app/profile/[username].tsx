import React from 'react';
import { ScrollView, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, CATEGORY_META, type CategoryKey } from '@/theme/colors';
import { Avatar, ErrorState, Glass, Press, Screen, SectionHeader, Skeleton, Tag } from '@/components/ui';
import { Header } from '@/components/Header';
import { StatTile } from '@/components/HomeParts';
import { Badge } from '@/components/ProfileParts';
import { MoreMenu } from '@/components/Social';
import { usePublicProfile } from '@/hooks/queries';
import { fmtDate } from '@/lib/time';

export default function PublicProfile() {
  const { username } = useLocalSearchParams<{ username: string }>(); const q = usePublicProfile(username); const d = q.data;
  const p = d?.profile;
  return (
    <Screen>
      <Header title="Profile" right={p ? [{ icon: 'share-outline', label: 'Share profile', onPress: () => void Share.share({ message: `${p.username} on CTF Radio` }) }] : undefined} />
      {q.isLoading ? <View style={{ padding: 16 }}><Skeleton h={220} r={20} /></View> : q.error || !d || !p ? <ErrorState error={q.error ?? new Error('Profile not found')} onRetry={() => void q.refetch()} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 80 }}>
          <Glass glow={C.purple} style={{ padding: 18, gap: 10, alignItems: 'center' }}>
            <Avatar name={p.username} uri={p.avatarUrl} size={84} />
            <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 28 }}>{p.username}</Text>
            {p.bio ? <Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 14, textAlign: 'center' }}>{p.bio}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>{p.organization ? <Tag label={p.organization} color={C.amber} icon="school-outline" /> : null}{p.country ? <Tag label={p.country} color={C.blue} /> : null}{(p.categories as CategoryKey[]).map((c) => <Tag key={c} label={CATEGORY_META[c].label} color={CATEGORY_META[c].color} />)}</View>
            <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>Joined {fmtDate(p.joinedAt)} · bio, organization and country are user-reported</Text>
            <MoreMenu targetType="user" targetId={p.id} ownerId={p.id} />
          </Glass>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}><StatTile label="Saved CTFs" value={d.stats.savedEvents ?? 0} color={C.lime} icon="star" /><StatTile label="Participated" value={d.stats.participated ?? 0} color={C.green} icon="flag" /><StatTile label="Writeups" value={d.stats.writeups ?? 0} color={C.blue} icon="document-text" /><StatTile label="Streak" value={d.stats.currentStreak ?? 0} color={C.pink} icon="flame" /></View>
          <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11, marginTop: -8 }}>Statistics are system-verified activity inside CTF Radio.</Text>
          {d.achievements.length ? <View><SectionHeader title="Achievements" icon="trophy" accent={C.amber} /><Glass style={{ padding: 14, flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 }}>{d.achievements.map((a, i) => <Badge key={a.key} k={a.key} i={i} title={a.title} icon={a.icon} unlocked />)}</Glass></View> : null}
          {d.teams.length ? <View><SectionHeader title="Teams" icon="people" />{d.teams.map((t) => <Press key={t.id} onPress={() => router.push({ pathname: '/teams/[id]', params: { id: t.id } })} style={{ marginBottom: 8 }}><Glass style={{ padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}><Text style={{ flex: 1, color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 17 }}>{t.name}</Text><Tag label={t.role} color={C.purple} /></Glass></Press>)}</View> : null}
          {d.writeups.length ? <View><SectionHeader title="Recent writeups" icon="document-text" accent={C.green} />{d.writeups.map((w) => <Press key={w.id} onPress={() => router.push({ pathname: '/writeups/[id]', params: { id: w.id } })} style={{ marginBottom: 8 }}><Glass style={{ padding: 12 }}><Text numberOfLines={1} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 16 }}>{w.title}</Text><Text style={{ color: C.mute, fontSize: 12, fontFamily: 'Inter_400Regular' }}>{w.ctfName} · {CATEGORY_META[w.category].label}</Text></Glass></Press>)}</View> : null}
        </ScrollView>
      )}
    </Screen>
  );
}
