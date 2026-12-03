import React from 'react';
import { RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { C, CATEGORY_META } from '@/theme/colors';
import { Avatar, Glass, Icon, NeonButton, Press, Screen, SectionHeader, Skeleton, Tag, FadeUp, type IconName } from '@/components/ui';
import { Header } from '@/components/Header';
import { StatTile } from '@/components/HomeParts';
import { ActivityChart } from '@/components/BarChart';
import { Badge, LevelBar } from '@/components/ProfileParts';
import { useMyParticipations, useStats, useUnread } from '@/hooks/queries';
import { useMe } from '@/store/auth';
import { activityPoints, levelOf } from '@/lib/level';
import { fmtDate } from '@/lib/time';

const Link = ({ icon, label, onPress, color = C.purple, badge }: { icon: IconName; label: string; onPress: () => void; color?: string; badge?: number }) => (
  <Press onPress={onPress}><Glass style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}><Icon name={icon} size={22} color={color} /><Text style={{ flex: 1, color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{label}</Text>{badge ? <View style={{ backgroundColor: C.red, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1 }}><Text style={{ color: '#fff', fontSize: 11, fontFamily: 'Inter_600SemiBold' }}>{badge}</Text></View> : null}<Icon name="chevron-forward" size={18} color={C.mute} /></Glass></Press>
);

export default function Profile() {
  const me = useMe(); const qc = useQueryClient(); const stats = useStats(); const parts = useMyParticipations(); const unread = useUnread();
  const s = stats.data?.stats; const lv = s ? levelOf(activityPoints(s)) : null;
  if (!me) return null;
  return (
    <Screen>
      <Header title="Profile" back={false} right={[{ icon: 'settings-outline', label: 'Settings', onPress: () => router.push('/settings') }]} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 16 }} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={stats.isRefetching} onRefresh={() => void qc.invalidateQueries()} tintColor={C.purple} />}>
        <FadeUp>
          <Glass glow={C.purple} style={{ padding: 18, gap: 12, alignItems: 'center' }}>
            <View style={{ padding: 3, borderRadius: 50, borderWidth: 2, borderColor: C.purple, shadowColor: C.purple, shadowOpacity: 0.9, shadowRadius: 16 }}><Avatar name={me.username} uri={me.avatarUrl} size={86} /></View>
            <View style={{ alignItems: 'center', gap: 2 }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 30 }}>{me.username}</Text><Text style={{ color: C.purple, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>@{me.username}{me.role !== 'user' ? ` · ${me.role}` : ''}</Text></View>
            {me.bio ? <Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 14, textAlign: 'center', lineHeight: 20 }}>{me.bio}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
              {me.organization ? <Tag label={me.organization} color={C.amber} icon="school-outline" /> : null}{me.country ? <Tag label={me.country} color={C.blue} icon="flag-outline" /> : null}
              {me.categories.map((c) => <Tag key={c} label={CATEGORY_META[c].label} color={CATEGORY_META[c].color} />)}{me.interests.map((i) => <Tag key={i} label={i} color={C.mute} />)}
            </View>
            <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
              <NeonButton label="Edit profile" icon="create-outline" small style={{ flex: 1 }} onPress={() => router.push('/profile/edit')} />
              <NeonButton label="Share" icon="share-outline" variant="ghost" small style={{ flex: 1 }} onPress={() => void Share.share({ message: `Check out ${me.username}'s CTF Radio profile` })} />
            </View>
          </Glass>
        </FadeUp>

        {stats.isLoading ? <Skeleton h={220} r={20} /> : s && lv ? (
          <>
            <FadeUp i={1}><LevelBar level={lv.level} progress={lv.progress} points={activityPoints(s)} next={lv.next} /></FadeUp>
            <FadeUp i={2} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <StatTile label="Saved CTFs" value={s.savedEvents} color={C.lime} icon="star" /><StatTile label="Teams" value={s.teams} color={C.purple} icon="people" />
              <StatTile label="Writeups" value={s.writeups} color={C.blue} icon="document-text" /><StatTile label="Best streak (days)" value={s.longestStreak} color={C.pink} icon="flame" />
            </FadeUp>
            <FadeUp i={3}><SectionHeader title="Achievements" icon="trophy" accent={C.amber} />
              <Glass style={{ padding: 14, flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, justifyContent: 'space-between' }}>{stats.data!.achievements.map((a, i) => <Badge key={a.key} k={a.key} i={i} title={a.title} icon={a.icon} unlocked={!!a.unlockedAt} desc={a.description} />)}</Glass>
              <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11, marginTop: 6 }}>{stats.data!.achievements.filter((a) => a.unlockedAt).length} of {stats.data!.achievements.length} unlocked · system-verified</Text></FadeUp>
            <FadeUp i={4}><SectionHeader title="Activity" icon="pulse" accent={C.green} /><Glass style={{ padding: 14 }}><ActivityChart data={stats.data!.activity} /></Glass></FadeUp>
          </>
        ) : null}

        <View><SectionHeader title="Participation history" icon="flag" accent={C.green} />
          {parts.data?.items.length ? parts.data.items.slice(0, 8).map((p) => (
            <Press key={p.id} onPress={() => router.push({ pathname: '/event/[id]', params: { id: p.event.id } })} style={{ marginBottom: 8 }}><Glass style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 16 }}>{p.event.title}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{fmtDate(p.event.start)}{p.teamName ? ` · ${p.teamName}` : ''}{p.placement ? ` · #${p.placement}` : ''}</Text></View>
              <Tag label={p.status === 'participated' ? 'Participated' : 'Planning'} color={p.status === 'participated' ? C.green : C.blue} /><Tag label="user-reported" color={C.mute} /></Glass></Press>
          )) : <Glass style={{ padding: 14 }}><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 14 }}>No participation recorded yet. Open a finished event and tap "I played".</Text></Glass>}
          <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11, marginTop: 4 }}>Participation is self-reported. CTF Radio does not import or invent CTFtime rankings.</Text>
        </View>

        <View style={{ gap: 10 }}>
          <Link icon="star-outline" label="Saved CTFs" color={C.lime} onPress={() => router.push('/saved')} />
          <Link icon="notifications-outline" label="Notifications" color={C.pink} badge={unread.data?.unread} onPress={() => router.push('/notifications')} />
          <Link icon="people-outline" label="My teams" color={C.purple} onPress={() => router.push('/teams')} />
          <Link icon="school-outline" label="Learning hub" color={C.green} onPress={() => router.push('/writeups')} />
          <Link icon="eye-outline" label="View my public profile" color={C.blue} onPress={() => router.push({ pathname: '/profile/[username]', params: { username: me.username } })} />
          {me.role !== 'user' ? <Link icon="shield-half-outline" label="Admin console" color={C.red} onPress={() => router.push('/admin')} /> : null}
        </View>
      </ScrollView>
    </Screen>
  );
}
