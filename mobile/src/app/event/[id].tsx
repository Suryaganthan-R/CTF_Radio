import React, { useState } from 'react';
import { Linking, ScrollView, Share, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { C } from '@/theme/colors';
import { Chip, EmptyState, ErrorState, FadeUp, Glass, Icon, NeonButton, Press, Screen, Skeleton, Tag, type IconName } from '@/components/ui';
import { Header } from '@/components/Header';
import { Countdown } from '@/components/Countdown';
import { EventLogo, StatusBadge, ratingLabel } from '@/components/EventCard';
import { Sheet } from '@/components/Sheet';
import { SyncBadge } from '@/components/Feedback';
import { useBookmark, useEvent, useParticipation, useSetReminders } from '@/hooks/queries';
import { useNow } from '@/hooks/useNow';
import { REMINDER_OPTIONS, fmtDateTime, fmtDuration, fmtUtc, liveStatus, localTz, timeAgo } from '@/lib/time';
import { Field } from '@/components/ui';
import { toast } from '@/store/toast';
import { track } from '@/lib/monitoring';

const Row = ({ icon, label, value, sub }: { icon: IconName; label: string; value: string; sub?: string }) => (
  <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.lineSoft }}>
    <Icon name={icon} size={18} color={C.purple} />
    <Text style={{ width: 84, color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{label}</Text>
    <View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>{value}</Text>{sub ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{sub}</Text> : null}</View>
  </View>
);

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useEvent(id); const now = useNow(1000);
  const bookmark = useBookmark(); const setRem = useSetReminders(); const part = useParticipation();
  const [remSheet, setRemSheet] = useState(false); const [partSheet, setPartSheet] = useState(false);
  const [picked, setPicked] = useState<number[]>([]); const [team, setTeam] = useState(''); const [place, setPlace] = useState('');
  const e = q.data?.item; const status = e ? liveStatus(e, now) : 'upcoming';

  const share = async () => { if (!e) return; track('share_event'); await Share.share({ title: e.title, message: `${e.title}\n${fmtUtc(e.start)}\n${e.ctftimeUrl}` }); };
  const openRem = () => { setPicked(e?.reminders ?? []); setRemSheet(true); };
  const toggleRem = (m: number) => setPicked((p) => (p.includes(m) ? p.filter((x) => x !== m) : [...p, m]));
  const openUrl = (u: string | null) => { if (!u) return toast.error('No link available'); void Linking.openURL(u).catch(() => toast.error('Could not open link')); };

  return (
    <Screen>
      <Header title="Event" right={e ? [{ icon: 'share-outline', label: 'Share', onPress: share }, { icon: e.bookmarked ? 'star' : 'star-outline', label: e.bookmarked ? 'Remove bookmark' : 'Bookmark', color: e.bookmarked ? C.lime : C.soft, onPress: () => bookmark.mutate({ id: e.id, on: !e.bookmarked }) }] : undefined} />
      {q.isLoading ? <View style={{ padding: 16, gap: 14 }}><Skeleton h={90} r={20} /><Skeleton h={150} r={20} /><Skeleton h={260} r={20} /></View> : q.error || !e ? <ErrorState error={q.error ?? new Error('Event not found')} onRetry={() => void q.refetch()} /> : (
        <>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 150, gap: 16 }} showsVerticalScrollIndicator={false}>
            <FadeUp style={{ alignItems: 'center', gap: 10 }}>
              <EventLogo e={e} size={84} />
              <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 30, textAlign: 'center', lineHeight: 32 }}>{e.title}</Text>
              <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>Organized by {e.organizers.map((o) => o.name).join(', ') || 'an unlisted organizer'}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
                <StatusBadge e={e} now={now} />{e.format ? <Tag label={e.format} color={C.purple} /> : null}
                <Tag label={e.onsite ? 'On-site' : 'Online'} color={e.onsite ? C.amber : C.blue} />
                {e.participation ? <Tag label={e.participation === 'participated' ? 'Participated' : 'Planning to play'} color={C.green} icon="flag" /> : null}
              </View>
            </FadeUp>

            <FadeUp i={1}>
              <Glass glow={status === 'live' ? C.green : undefined} live={status === 'live'} style={{ padding: 18, alignItems: 'center' }}>
                {status === 'completed' ? <View style={{ alignItems: 'center', gap: 4 }}><Icon name="checkmark-done-circle" size={34} color={C.mute} /><Text style={{ color: C.soft, fontFamily: 'Rajdhani_700Bold', fontSize: 20 }}>This event has finished</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Ended {timeAgo(e.finish, now)}</Text></View>
                  : <Countdown target={status === 'live' ? e.finish : e.start} label={status === 'live' ? 'Ends in' : 'Starts in'} color={status === 'live' ? C.green : C.lime} />}
              </Glass>
            </FadeUp>

            {q.data?.conflicts.length ? <FadeUp i={2}><Glass style={{ padding: 14, borderColor: C.amber, flexDirection: 'row', gap: 10 }}><Icon name="warning" size={20} color={C.amber} /><View style={{ flex: 1 }}><Text style={{ color: C.amber, fontFamily: 'Rajdhani_700Bold', fontSize: 16 }}>Schedule conflict</Text><Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>Overlaps with your saved {q.data.conflicts.map((c) => c.title).join(', ')}.</Text></View></Glass></FadeUp> : null}

            <FadeUp i={2}>
              <Glass style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
                <Row icon="play-circle-outline" label="Start" value={fmtDateTime(e.start)} sub={`${fmtUtc(e.start)}`} />
                <Row icon="stop-circle-outline" label="End" value={fmtDateTime(e.finish)} sub={`${fmtUtc(e.finish)}`} />
                <Row icon="hourglass-outline" label="Duration" value={fmtDuration(e.start, e.finish)} sub={`Shown in your timezone (${localTz()})`} />
                <Row icon="layers-outline" label="Format" value={e.format ?? 'Not specified'} />
                <Row icon="location-outline" label="Location" value={e.location ?? (e.onsite ? 'Not provided' : 'Online')} sub={e.onsite ? 'On-site event' : 'Played remotely'} />
                <Row icon="speedometer-outline" label="Rating" value={e.weight === null ? 'Not rated yet' : ratingLabel(e.weight).replace('Rated ', '')} sub={e.weight === null ? 'CTFtime assigns the rating weight after the event' : 'CTFtime rating weight'} />
                <Row icon="people-outline" label="Teams" value={e.participants === null ? 'Unavailable' : String(e.participants)} sub="Registered/interested teams on CTFtime" />
                {e.restrictions ? <Row icon="lock-closed-outline" label="Eligibility" value={e.restrictions} /> : null}
                {e.prizes ? <Row icon="gift-outline" label="Prizes" value={e.prizes} /> : null}
              </Glass>
            </FadeUp>

            {e.description ? <FadeUp i={3}><Glass style={{ padding: 16, gap: 8 }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 18 }}>About</Text><Text selectable style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21 }}>{e.description.replace(/\r\n/g, '\n')}</Text></Glass></FadeUp> : null}

            <FadeUp i={4} style={{ gap: 6 }}>
              <SyncBadge sync={q.data?.sync} />
              <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>Event record last refreshed from CTFtime {timeAgo(e.lastSyncedAt, now)}. Always confirm details on the official site before registering.</Text>
            </FadeUp>
          </ScrollView>

          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 28, backgroundColor: 'rgba(5,3,10,0.94)', borderTopWidth: 1, borderTopColor: C.line, gap: 10 }}>
            <NeonButton label={e.url ? 'Visit Official Site' : 'Open on CTFtime'} icon="open-outline" variant="lime" onPress={() => openUrl(e.url ?? e.ctftimeUrl)} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <NeonButton label={e.bookmarked ? 'Saved' : 'Bookmark'} icon={e.bookmarked ? 'star' : 'star-outline'} variant="ghost" small style={{ flex: 1 }} onPress={() => bookmark.mutate({ id: e.id, on: !e.bookmarked })} />
              <NeonButton label={e.reminders?.length ? `Reminders (${e.reminders.length})` : 'Set Reminder'} icon={e.reminders?.length ? 'notifications' : 'notifications-outline'} variant="ghost" small style={{ flex: 1 }} onPress={openRem} disabled={status === 'completed'} />
              <NeonButton label="I played" icon="flag-outline" variant="ghost" small style={{ flex: 1 }} onPress={() => setPartSheet(true)} />
            </View>
          </View>

          <Sheet visible={remSheet} onClose={() => setRemSheet(false)}>
            <View style={{ gap: 14 }}>
              <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 24 }}>Remind me before it starts</Text>
              <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>Pick one or more. Reminders adapt automatically if the organizers change the start time.</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{REMINDER_OPTIONS.map((o) => <Chip key={o.m} label={o.label} selected={picked.includes(o.m)} onPress={() => toggleRem(o.m)} color={C.pink} icon="notifications-outline" />)}</View>
              <NeonButton label={picked.length ? 'Save reminders' : 'Clear reminders'} icon="checkmark" loading={setRem.isPending} onPress={() => setRem.mutate({ id: e.id, minutes: picked }, { onSuccess: () => setRemSheet(false) })} variant="lime" />
            </View>
          </Sheet>
          <Sheet visible={partSheet} onClose={() => setPartSheet(false)}>
            <View style={{ gap: 14 }}>
              <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 24 }}>Your participation</Text>
              <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>This is self-reported and shown on your profile as user-reported, not verified.</Text>
              <Field label="Team name (optional)" value={team} onChangeText={setTeam} placeholder="Solo or team name" maxLength={60} />
              <Field label="Final placement (optional)" value={place} onChangeText={(t) => setPlace(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="e.g. 42" maxLength={6} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <NeonButton label="Planning to play" variant="ghost" style={{ flex: 1 }} loading={part.isPending} onPress={() => part.mutate({ id: e.id, body: { status: 'planning' } }, { onSuccess: () => { setPartSheet(false); toast.success('Marked as planning'); } })} disabled={status === 'completed'} />
                <NeonButton label="I participated" variant="lime" style={{ flex: 1 }} loading={part.isPending} disabled={status === 'upcoming'} onPress={() => part.mutate({ id: e.id, body: { status: 'participated', teamName: team.trim() || null, placement: place ? Number(place) : null } }, { onSuccess: () => { setPartSheet(false); toast.success('Participation recorded'); } })} />
              </View>
              {e.participation ? <Press onPress={() => part.mutate({ id: e.id, body: null }, { onSuccess: () => setPartSheet(false) })} style={{ alignSelf: 'center', padding: 6 }}><Text style={{ color: C.red, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>Remove my participation</Text></Press> : null}
            </View>
          </Sheet>
        </>
      )}
      {!q.isLoading && !e && !q.error ? <EmptyState title="Event not found" /> : null}
    </Screen>
  );
}
