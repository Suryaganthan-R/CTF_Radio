import React, { memo, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Animated, { LinearTransition, FadeIn, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { C } from '@/theme/colors';
import type { CtfEvent } from '@/lib/types';
import { fmtDate, fmtDuration, fmtTime, liveStatus, relativeUntil } from '@/lib/time';
import { useBookmark } from '@/hooks/queries';
import { Glass, Icon, Press, Tag, FadeUp } from './ui';
import { useEffect } from 'react';
import * as H from '@/lib/haptics';

export function EventLogo({ e, size = 48 }: { e: Pick<CtfEvent, 'logo' | 'title'>; size?: number }) {
  return e.logo ? (
    <Image source={{ uri: e.logo }} style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: '#fff' }} contentFit="contain" cachePolicy="disk" transition={200} accessibilityLabel={`${e.title} logo`} recyclingKey={e.logo} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: C.purple, fontFamily: 'Orbitron_700Bold', fontSize: size * 0.4 }}>{e.title.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

export function LiveDot() {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 700 })), -1); }, [p]);
  const ring = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 1], [0.7, 0]), transform: [{ scale: interpolate(p.value, [0, 1], [1, 2.6]) }] }));
  return (<View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }}><Animated.View style={[{ position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: C.green }, ring]} /><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.green }} /></View>);
}

export function StatusBadge({ e, now }: { e: CtfEvent; now: number }) {
  const s = liveStatus(e, now);
  if (s === 'live') return (<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(57,255,136,0.16)', borderWidth: 1, borderColor: C.green }}><LiveDot /><Text style={{ color: C.green, fontFamily: 'Rajdhani_700Bold', fontSize: 12, letterSpacing: 1 }}>LIVE</Text></View>);
  if (s === 'completed') return <Tag label="Completed" color={C.mute} />;
  return <Tag label="Upcoming" color={C.blue} />;
}

export const ratingLabel = (w: number | null) => (w === null ? 'Unrated' : `Rated ${w.toFixed(1)}`);

function BookmarkStar({ on, onPress }: { on: boolean; onPress: () => void }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Press haptic={false} hitSlop={10} onPress={() => { s.value = withSequence(withSpring(1.45, { damping: 6 }), withSpring(1)); onPress(); }} accessibilityLabel={on ? 'Remove bookmark' : 'Bookmark'} accessibilityState={{ selected: on }}>
      <Animated.View style={a}><Icon name={on ? 'star' : 'star-outline'} size={22} color={on ? C.lime : C.mute} /></Animated.View>
    </Press>
  );
}

export const EventCard = memo(function EventCard({ e, now, index = 0, compact }: { e: CtfEvent; now: number; index?: number; compact?: boolean }) {
  const bookmark = useBookmark();
  const [open, setOpen] = useState(false);
  const status = liveStatus(e, now);
  const x = useSharedValue(0);
  const toggle = () => bookmark.mutate({ id: e.id, on: !e.bookmarked });
  const fireSave = () => { if (!e.bookmarked) toggle(); else H.tap(); };
  // Swipe right to save. Vertical scrolling keeps priority (fails on >12px vertical drift).
  const pan = usePanGesture({
    activeOffsetX: [-14, 14], failOffsetY: [-12, 12],
    onUpdate: (ev) => { 'worklet'; x.value = Math.max(0, Math.min(ev.translationX, 120)); },
    onDeactivate: () => { 'worklet'; if (x.value > 80) scheduleOnRN(fireSave); x.value = withSpring(0, { damping: 16 }); },
  });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const hint = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, 80], [0, 1]), transform: [{ scale: interpolate(x.value, [0, 80], [0.6, 1.1]) }] }));
  void Gesture;
  return (
    <FadeUp i={index}>
      <View>
        <Animated.View style={[{ position: 'absolute', left: 18, top: 0, bottom: 0, justifyContent: 'center' }, hint]}><Icon name="star" size={28} color={C.lime} /></Animated.View>
        <GestureDetector gesture={pan}>
          <Animated.View style={slide} layout={LinearTransition.springify().damping(18)}>
            <Press onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })} scale={0.985} accessibilityRole="link" accessibilityLabel={`${e.title}, ${status}`}>
              <Glass live={status === 'live'} glow={status === 'live' ? C.green : undefined} style={{ padding: 14 }}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <EventLogo e={e} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text numberOfLines={2} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 18, lineHeight: 21 }}>{e.title}</Text>
                    <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>
                      {status === 'live' ? `Ends ${relativeUntil(e.finish, now)}` : status === 'upcoming' ? `${fmtDate(e.start, { month: 'short', day: 'numeric' })} · ${fmtTime(e.start)} · ${relativeUntil(e.start, now)}` : `${fmtDate(e.start)} · ${fmtDuration(e.start, e.finish)}`}
                    </Text>
                  </View>
                  <BookmarkStar on={!!e.bookmarked} onPress={toggle} />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, alignItems: 'center' }}>
                  <StatusBadge e={e} now={now} />
                  {e.format ? <Tag label={e.format} color={C.purple} /> : null}
                  <Tag label={e.onsite ? 'On-site' : 'Online'} color={e.onsite ? C.amber : C.blue} icon={e.onsite ? 'location-outline' : 'globe-outline'} />
                  <Tag label={ratingLabel(e.weight)} color={e.weight === null ? C.mute : C.green} icon="speedometer-outline" />
                  {e.reminders?.length ? <Tag label="Reminder" color={C.pink} icon="notifications" /> : null}
                  <View style={{ flex: 1 }} />
                  {!compact ? <Press haptic={false} hitSlop={10} onPress={() => setOpen((o) => !o)} accessibilityLabel={open ? 'Collapse details' : 'Expand details'}><Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.mute} /></Press> : null}
                </View>
                {open ? (
                  <Animated.View entering={FadeIn.duration(250)} style={{ marginTop: 12, gap: 8, borderTopWidth: 1, borderTopColor: C.lineSoft, paddingTop: 12 }}>
                    <Row icon="people-outline" text={e.organizers.length ? e.organizers.map((o) => o.name).join(', ') : 'Organizer not listed'} />
                    <Row icon="location-outline" text={e.location ?? (e.onsite ? 'Location not provided' : 'Online')} />
                    <Row icon="trophy-outline" text={e.participants !== null ? `${e.participants} teams on CTFtime` : 'Team count unavailable'} />
                    {e.description ? <Text numberOfLines={4} style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19 }}>{e.description.replace(/\s+/g, ' ')}</Text> : null}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                      <Press onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })} style={{ flex: 1, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: C.line, alignItems: 'center' }}><Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>Full details</Text></Press>
                      {(e.url ?? e.ctftimeUrl) ? <Press onPress={() => void Linking.openURL((e.url ?? e.ctftimeUrl)!)} style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: 'rgba(168,85,247,0.2)', borderWidth: 1, borderColor: C.purple, alignItems: 'center' }}><Text style={{ color: '#fff', fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>Official site ↗</Text></Press> : null}
                    </View>
                  </Animated.View>
                ) : null}
              </Glass>
            </Press>
          </Animated.View>
        </GestureDetector>
      </View>
    </FadeUp>
  );
});
const Row = ({ icon, text }: { icon: React.ComponentProps<typeof Icon>['name']; text: string }) => (<View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name={icon} size={15} color={C.purple} /><Text style={{ flex: 1, color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{text}</Text></View>);
