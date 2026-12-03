import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { C } from '@/theme/colors';
import type { CtfEvent } from '@/lib/types';
import { fmtDateTime } from '@/lib/time';
import { Glass, Icon, Press, Tag, type IconName } from './ui';
import { Countdown } from './Countdown';
import { EventLogo, StatusBadge, ratingLabel } from './EventCard';
import { AnimatedNumber } from './AnimatedNumber';

export function FeaturedHero({ e, now }: { e: CtfEvent; now: number }) {
  const live = +new Date(e.start) <= now;
  return (
    <Press onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })} scale={0.985} accessibilityRole="link" accessibilityLabel={`Featured: ${e.title}`}>
      <Glass glow={live ? C.green : C.purple} live={live} style={{ borderRadius: 24 }}>
        <LinearGradient colors={live ? ['rgba(57,255,136,0.14)', 'rgba(11,8,20,0)'] : ['rgba(124,58,237,0.32)', 'rgba(56,189,248,0.06)']} style={{ padding: 18, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Tag label="FEATURED" color={C.lime} icon="flash" /><StatusBadge e={e} now={now} /></View>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <EventLogo e={e} size={60} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text numberOfLines={2} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 24, lineHeight: 26 }}>{e.title}</Text>
              <Text numberOfLines={1} style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{e.organizers.map((o) => o.name).join(', ') || 'Organizer not listed'}</Text>
            </View>
          </View>
          <Countdown target={live ? e.finish : e.start} label={live ? 'Ends in' : 'Starts in'} color={live ? C.green : C.lime} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
            <Tag label={fmtDateTime(e.start)} color={C.blue} icon="time-outline" />{e.format ? <Tag label={e.format} color={C.purple} /> : null}
            <Tag label={e.onsite ? 'On-site' : 'Online'} color={e.onsite ? C.amber : C.blue} /><Tag label={ratingLabel(e.weight)} color={e.weight === null ? C.mute : C.green} />
          </View>
        </LinearGradient>
      </Glass>
    </Press>
  );
}

export function QuickAction({ icon, label, color, onPress, badge }: { icon: IconName; label: string; color: string; onPress: () => void; badge?: number }) {
  return (
    <Press onPress={onPress} style={{ flex: 1 }} accessibilityLabel={label}>
      <Glass style={{ alignItems: 'center', paddingVertical: 14, gap: 6, borderColor: `${color}66` }}>
        <View><Icon name={icon} size={24} color={color} />{badge ? <View style={{ position: 'absolute', top: -6, right: -10, backgroundColor: C.red, borderRadius: 8, minWidth: 16, paddingHorizontal: 4, alignItems: 'center' }}><Text style={{ color: '#fff', fontSize: 10, fontFamily: 'Inter_600SemiBold' }}>{badge}</Text></View> : null}</View>
        <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 11 }}>{label}</Text>
      </Glass>
    </Press>
  );
}

export function StatTile({ label, value, color, icon }: { label: string; value: number; color: string; icon: IconName }) {
  return (
    <Glass style={{ flex: 1, minWidth: '45%', padding: 14, gap: 4 }}>
      <Icon name={icon} size={18} color={color} />
      <AnimatedNumber value={value} style={{ color: C.text, fontFamily: 'Orbitron_700Bold', fontSize: 24 }} />
      <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{label}</Text>
    </Glass>
  );
}

export function MiniEvent({ e, now }: { e: CtfEvent; now: number }) {
  return (
    <Press onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })} style={{ width: 232 }} accessibilityRole="link" accessibilityLabel={e.title}>
      <Glass style={{ padding: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><EventLogo e={e} size={38} /><Text numberOfLines={2} style={{ flex: 1, color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 16, lineHeight: 18 }}>{e.title}</Text></View>
        <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{fmtDateTime(e.start)}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}><StatusBadge e={e} now={now} />{e.reason ? <Tag label={e.reason.length > 22 ? e.reason.slice(0, 21) + '…' : e.reason} color={C.pink} /> : <Tag label={e.onsite ? 'On-site' : 'Online'} color={C.blue} />}</View>
      </Glass>
    </Press>
  );
}
export const HScroll = ({ children }: { children: React.ReactNode }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 8 }} style={{ marginHorizontal: -16, paddingHorizontal: 16 }}>{children}</ScrollView>;
