import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { C } from '@/theme/colors';
import { Chip, EmptyState, ErrorState, Glass, Icon, Press, Screen, Skeleton, Tag } from '@/components/ui';
import { Header } from '@/components/Header';
import { SwipeView } from '@/components/SwipeView';
import { SyncBadge } from '@/components/Feedback';
import { EventLogo, StatusBadge } from '@/components/EventCard';
import { useCalendarRange } from '@/hooks/queries';
import { useNow } from '@/hooks/useNow';
import type { CtfEvent } from '@/lib/types';
import { addDays, dayKey, fmtDate, fmtTime, localTz, sameDay, startOfDay } from '@/lib/time';
import * as H from '@/lib/haptics';

type View_ = 'month' | 'week' | 'day';
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);

export default function CalendarScreen() {
  const now = useNow(30_000);
  const [view, setView] = useState<View_>('month'); const [cursor, setCursor] = useState(() => startOfDay(new Date())); const [selected, setSelected] = useState(() => startOfDay(new Date()));
  const [savedOnly, setSavedOnly] = useState(false);
  const monthStart = startOfMonth(cursor);
  const q = useCalendarRange(addDays(monthStart, -8), addDays(addMonths(monthStart, 1), 8));
  const all = q.data?.items ?? [];
  const events = useMemo(() => (savedOnly ? all.filter((e) => e.bookmarked) : all), [all, savedOnly]);
  const conflictIds = useMemo(() => new Set((q.data?.conflicts ?? []).flat()), [q.data]);

  const byDay = useMemo(() => {
    const m = new Map<string, CtfEvent[]>();
    for (const e of events) {
      let d = startOfDay(new Date(e.start)); const end = new Date(e.finish);
      for (let i = 0; i < 62 && d <= end; i++, d = addDays(d, 1)) { const k = dayKey(d); (m.get(k) ?? m.set(k, []).get(k)!).push(e); }
    }
    return m;
  }, [events]);

  const step = (dir: 1 | -1) => {
    if (view === 'month') { const n = addMonths(monthStart, dir); setCursor(n); setSelected(sameMonth(n, new Date()) ? startOfDay(new Date()) : n); }
    else if (view === 'week') { const n = addDays(cursor, 7 * dir); setCursor(n); setSelected(addDays(selected, 7 * dir)); }
    else { const n = addDays(selected, dir); setSelected(n); setCursor(n); }
  };
  const goToday = () => { H.tap(); const t = startOfDay(new Date()); setCursor(t); setSelected(t); };
  const title = view === 'month' ? monthStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : view === 'week' ? `${fmtDate(weekStart(selected).toISOString(), { month: 'short', day: 'numeric' })} – ${fmtDate(addDays(weekStart(selected), 6).toISOString(), { month: 'short', day: 'numeric' })}` : fmtDate(selected.toISOString(), { weekday: 'long', month: 'long', day: 'numeric' });
  const dayEvents = byDay.get(dayKey(selected)) ?? [];

  return (
    <Screen>
      <Header title="CTF Calendar" back={false} right={[{ icon: savedOnly ? 'star' : 'star-outline', label: savedOnly ? 'Show all events' : 'Show saved only', color: savedOnly ? C.lime : C.soft, onPress: () => setSavedOnly((s) => !s) }, { icon: 'today-outline', label: 'Jump to today', onPress: goToday }]} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', gap: 8 }}>{(['month', 'week', 'day'] as const).map((v) => <Chip key={v} label={v[0]!.toUpperCase() + v.slice(1)} selected={view === v} onPress={() => setView(v)} color={C.blue} />)}</View>
        <Glass style={{ padding: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <Press onPress={() => step(-1)} accessibilityLabel="Previous" style={nav}><Icon name="chevron-back" size={20} color={C.text} /></Press>
            <Text accessibilityRole="header" style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 20 }}>{title}</Text>
            <Press onPress={() => step(1)} accessibilityLabel="Next" style={nav}><Icon name="chevron-forward" size={20} color={C.text} /></Press>
          </View>
          <SwipeView onPrev={() => step(-1)} onNext={() => step(1)}>
            {view === 'month' ? <MonthGrid month={monthStart} selected={selected} onSelect={(d) => { H.select(); setSelected(d); }} byDay={byDay} now={now} /> : view === 'week' ? <WeekStrip start={weekStart(selected)} selected={selected} onSelect={(d) => { H.select(); setSelected(d); }} byDay={byDay} now={now} /> : <DayHeader d={selected} count={dayEvents.length} />}
          </SwipeView>
        </Glass>
        {q.data ? <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><SyncBadge sync={q.data.sync} /><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>Times in {localTz()}</Text></View> : null}
        <Legend />
        {q.isLoading ? <Skeleton h={160} r={20} /> : q.error && !q.data ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
          <Animated.View layout={LinearTransition} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 20 }}>{fmtDate(selected.toISOString(), { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
              <Tag label={`${dayEvents.length} event${dayEvents.length === 1 ? '' : 's'}`} color={C.purple} />
            </View>
            {view === 'week' ? <WeekList start={weekStart(selected)} byDay={byDay} conflictIds={conflictIds} now={now} /> : dayEvents.length ? dayEvents.map((e) => <CalRow key={e.id} e={e} day={selected} conflict={conflictIds.has(e.id)} now={now} />) : <EmptyState icon="calendar-clear-outline" title={savedOnly ? 'No saved events this day' : 'No CTFs on this day'} body="Swipe the calendar to explore other dates." />}
          </Animated.View>
        )}
      </ScrollView>
    </Screen>
  );
}
const nav = { width: 38, height: 38, borderRadius: 19, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: C.raised };
const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
const weekStart = (d: Date) => addDays(startOfDay(d), -d.getDay());

function Dots({ evs, now }: { evs: CtfEvent[]; now: number }) {
  return <View style={{ flexDirection: 'row', gap: 2, height: 6 }}>{evs.slice(0, 3).map((e) => <View key={e.id} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: +new Date(e.start) <= now && +new Date(e.finish) >= now ? C.green : e.bookmarked ? C.lime : C.blue }} />)}</View>;
}
function DayCell({ d, selected, today, dim, evs, now, onSelect }: { d: Date; selected: boolean; today: boolean; dim?: boolean; evs: CtfEvent[]; now: number; onSelect: (d: Date) => void }) {
  return (
    <Press onPress={() => onSelect(d)} haptic={false} scale={0.88} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4 }} accessibilityLabel={`${fmtDate(d.toISOString(), { weekday: 'long', month: 'long', day: 'numeric' })}, ${evs.length} events`} accessibilityState={{ selected }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? C.violet : 'transparent', borderWidth: today && !selected ? 1.5 : 0, borderColor: C.green, shadowColor: C.purple, shadowOpacity: selected ? 0.9 : 0, shadowRadius: 10 }}>
        <Text style={{ color: selected ? '#fff' : dim ? C.line : C.text, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>{d.getDate()}</Text>
      </View>
      <Dots evs={evs} now={now} />
    </Press>
  );
}
function DowRow() { return <View style={{ flexDirection: 'row', marginBottom: 4 }}>{DOW.map((d) => <Text key={d} style={{ width: `${100 / 7}%`, textAlign: 'center', color: C.mute, fontFamily: 'Inter_600SemiBold', fontSize: 11 }}>{d}</Text>)}</View>; }
function MonthGrid({ month, selected, onSelect, byDay, now }: { month: Date; selected: Date; onSelect: (d: Date) => void; byDay: Map<string, CtfEvent[]>; now: number }) {
  const first = weekStart(month); const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i)); const rows = cells[35]!.getMonth() === month.getMonth() ? 6 : 5;
  return (<View><DowRow /><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{cells.slice(0, rows * 7).map((d) => <DayCell key={dayKey(d)} d={d} dim={d.getMonth() !== month.getMonth()} selected={sameDay(d, selected)} today={sameDay(d, new Date())} evs={byDay.get(dayKey(d)) ?? []} now={now} onSelect={onSelect} />)}</View></View>);
}
function WeekStrip({ start, selected, onSelect, byDay, now }: { start: Date; selected: Date; onSelect: (d: Date) => void; byDay: Map<string, CtfEvent[]>; now: number }) {
  return (<View><DowRow /><View style={{ flexDirection: 'row' }}>{Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => <DayCell key={dayKey(d)} d={d} selected={sameDay(d, selected)} today={sameDay(d, new Date())} evs={byDay.get(dayKey(d)) ?? []} now={now} onSelect={onSelect} />)}</View></View>);
}
const DayHeader = ({ d, count }: { d: Date; count: number }) => (<View style={{ alignItems: 'center', paddingVertical: 10, gap: 2 }}><Text style={{ color: C.green, fontFamily: 'Orbitron_700Bold', fontSize: 44 }}>{d.getDate()}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{d.toLocaleDateString(undefined, { weekday: 'long' })} · {count} event{count === 1 ? '' : 's'}</Text></View>);
const Legend = () => (<View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>{[[C.green, 'Live'], [C.lime, 'Saved'], [C.blue, 'Upcoming']].map(([c, l]) => <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} /><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{l}</Text></View>)}<View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon name="warning" size={12} color={C.amber} /><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Conflict</Text></View></View>);

function WeekList({ start, byDay, conflictIds, now }: { start: Date; byDay: Map<string, CtfEvent[]>; conflictIds: Set<string>; now: number }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((d) => (byDay.get(dayKey(d)) ?? []).length);
  if (!days.length) return <EmptyState icon="calendar-clear-outline" title="Quiet week" body="No CTFs this week. Swipe to see more." />;
  return <>{days.map((d) => <View key={dayKey(d)} style={{ gap: 8 }}><Text style={{ color: C.purple, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 1 }}>{fmtDate(d.toISOString(), { weekday: 'long', month: 'short', day: 'numeric' }).toUpperCase()}</Text>{byDay.get(dayKey(d))!.map((e) => <CalRow key={e.id} e={e} day={d} conflict={conflictIds.has(e.id)} now={now} />)}</View>)}</>;
}
function CalRow({ e, day, conflict, now }: { e: CtfEvent; day: Date; conflict: boolean; now: number }) {
  const starts = sameDay(new Date(e.start), day); const ends = sameDay(new Date(e.finish), day);
  return (
    <Animated.View entering={FadeIn.duration(300)}>
      <Press onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })} accessibilityLabel={e.title}>
        <Glass style={{ padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center', borderColor: conflict ? C.amber : undefined }}>
          <EventLogo e={e} size={42} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={1} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 17 }}>{e.title}</Text>
            <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{starts ? `Starts ${fmtTime(e.start)}` : ends ? `Ends ${fmtTime(e.finish)}` : 'All day · in progress'}{e.format ? ` · ${e.format}` : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><StatusBadge e={e} now={now} />{e.bookmarked ? <Icon name="star" size={14} color={C.lime} /> : null}{e.reminders?.length ? <Icon name="notifications" size={14} color={C.pink} /> : null}{conflict ? <Tag label="Conflict" color={C.amber} icon="warning" /> : null}</View>
          </View>
          <Icon name="chevron-forward" size={18} color={C.mute} />
        </Glass>
      </Press>
    </Animated.View>
  );
}
