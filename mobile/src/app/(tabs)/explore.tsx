import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { C } from '@/theme/colors';
import { Chip, EmptyState, ErrorState, EventSkeletonList, NeonButton, Press, Screen, Icon } from '@/components/ui';
import { EventCard } from '@/components/EventCard';
import { Header } from '@/components/Header';
import { SearchInput, useDebounced } from '@/components/SearchInput';
import { SyncBadge } from '@/components/Feedback';
import { Sheet } from '@/components/Sheet';
import { useEventList, useFormats, useRecommended, type EventFilters } from '@/hooks/queries';
import { useNow } from '@/hooks/useNow';
import { addDays } from '@/lib/time';
import * as H from '@/lib/haptics';

type Cat = 'all' | 'upcoming' | 'live' | 'completed' | 'week' | 'month' | 'online' | 'onsite' | 'recommended';
const CATS: { k: Cat; label: string; icon?: React.ComponentProps<typeof Icon>['name'] }[] = [
  { k: 'upcoming', label: 'Upcoming' }, { k: 'live', label: 'Live Now' }, { k: 'completed', label: 'Completed' }, { k: 'week', label: 'This Week' },
  { k: 'month', label: 'This Month' }, { k: 'online', label: 'Online' }, { k: 'onsite', label: 'On-site' }, { k: 'recommended', label: 'For You' }, { k: 'all', label: 'All' },
];
const WINDOWS = [{ k: 'any', label: 'Any time', days: 0 }, { k: '7', label: 'Next 7 days', days: 7 }, { k: '30', label: 'Next 30 days', days: 30 }, { k: '90', label: 'Next 90 days', days: 90 }];
const RATINGS = [{ k: 0, label: 'Any rating' }, { k: 1, label: 'Rated' }, { k: 25, label: '25+' }, { k: 50, label: '50+' }, { k: 75, label: '75+' }];
const SORTS = [{ k: 'default', label: 'Default' }, { k: 'start', label: 'Soonest first' }, { k: '-start', label: 'Latest first' }, { k: 'weight', label: 'Highest rated' }];

export default function Explore() {
  const params = useLocalSearchParams<{ status?: string }>();
  const [cat, setCat] = useState<Cat>((params.status as Cat) || 'upcoming');
  const [lastParam, setLastParam] = useState(params.status);
  if (params.status !== lastParam) { setLastParam(params.status); if (params.status) setCat(params.status as Cat); }
  const [q, setQ] = useState(''); const dq = useDebounced(q.trim());
  const [format, setFormat] = useState<string | undefined>(); const [win, setWin] = useState('any'); const [minW, setMinW] = useState(0); const [sort, setSort] = useState('default');
  const [sheet, setSheet] = useState(false); const now = useNow(30_000);
  const formats = useFormats();

  const filters = useMemo<EventFilters>(() => {
    const f: EventFilters = { status: 'all' };
    if (cat === 'upcoming' || cat === 'live' || cat === 'completed') f.status = cat;
    if (cat === 'week') { f.status = 'all'; f.range = 'week'; } if (cat === 'month') { f.status = 'all'; f.range = 'month'; }
    if (cat === 'online') { f.status = 'upcoming'; f.onsite = false; } if (cat === 'onsite') { f.status = 'upcoming'; f.onsite = true; }
    if (dq) f.q = dq; if (format) f.format = format;
    if (win !== 'any') { f.from = new Date().toISOString(); f.to = addDays(new Date(), Number(win)).toISOString(); }
    if (minW === 1) f.rated = true; else if (minW > 1) f.minWeight = minW;
    if (sort !== 'default') f.sort = sort;
    return f;
  }, [cat, dq, format, win, minW, sort]);
  const isRec = cat === 'recommended';
  const list = useEventList(filters, !isRec); const rec = useRecommended();
  const active = (format ? 1 : 0) + (win !== 'any' ? 1 : 0) + (minW ? 1 : 0) + (sort !== 'default' ? 1 : 0);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => { setRefreshing(true); await (isRec ? rec.refetch() : list.refetch()); setRefreshing(false); H.success(); }, [isRec, rec, list]);
  const events = isRec ? (rec.data?.items ?? []) : list.events;
  const loading = isRec ? rec.isLoading : list.isLoading; const error = isRec ? rec.error : list.error;
  const sync = isRec ? rec.data?.sync : list.sync;
  const reset = () => { setFormat(undefined); setWin('any'); setMinW(0); setSort('default'); };

  return (
    <Screen>
      <Header title="Explore CTFs" back={false} right={[{ icon: 'options-outline', label: 'Filters', onPress: () => setSheet(true), color: active ? C.lime : C.soft, badge: active > 0 }]} />
      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <SearchInput value={q} onChangeText={setQ} placeholder="Search by name or organizer…" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }}>{CATS.map((c) => <Chip key={c.k} label={c.label} selected={cat === c.k} onPress={() => setCat(c.k)} />)}</ScrollView>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>{sync ? <SyncBadge sync={sync} /> : <View />}{!isRec && list.total !== undefined ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{list.total} event{list.total === 1 ? '' : 's'}</Text> : null}</View>
      </View>
      {loading ? <View style={{ padding: 16 }}><EventSkeletonList n={5} /></View> : error && !events.length ? <ErrorState error={error} onRetry={() => void (isRec ? rec.refetch() : list.refetch())} /> : (
        <FlatList
          data={events} keyExtractor={(e) => e.id} contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 12 }} showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => <EventCard e={item} now={now} index={index} />}
          onEndReachedThreshold={0.6} onEndReached={() => { if (!isRec && list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage(); }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.purple} colors={[C.purple]} progressBackgroundColor={C.surface} />}
          initialNumToRender={6} windowSize={7} maxToRenderPerBatch={6} removeClippedSubviews
          ListFooterComponent={list.isFetchingNextPage ? <EventSkeletonList n={1} /> : events.length > 8 && !isRec && !list.hasNextPage ? <Text style={{ color: C.mute, textAlign: 'center', fontFamily: 'Inter_400Regular', fontSize: 12, padding: 12 }}>You've reached the end of the list</Text> : undefined}
          ListEmptyComponent={<EmptyState icon="search-outline" title={dq ? `No results for "${dq}"` : isRec ? 'No recommendations yet' : 'No events match'} body={isRec ? 'Save or participate in a few events and we will suggest similar ones.' : 'Try different filters or a broader search.'} action={active || dq ? { label: 'Clear filters', onPress: () => { reset(); setQ(''); } } : undefined} />}
        />
      )}
      <Sheet visible={sheet} onClose={() => setSheet(false)}>
        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 560 }} contentContainerStyle={{ gap: 18, paddingBottom: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 24 }}>Filters</Text><Press onPress={reset}><Text style={{ color: C.purple, fontFamily: 'Inter_600SemiBold' }}>Reset</Text></Press></View>
          <Group title="Date window"><View style={wrap}>{WINDOWS.map((w) => <Chip key={w.k} label={w.label} selected={win === w.k} onPress={() => setWin(w.k)} color={C.blue} />)}</View></Group>
          <Group title="Format"><View style={wrap}><Chip label="Any" selected={!format} onPress={() => setFormat(undefined)} color={C.green} />{(formats.data?.formats ?? []).map((f) => <Chip key={f} label={f} selected={format === f} onPress={() => setFormat(f)} color={C.green} />)}</View></Group>
          <Group title="CTFtime rating weight" note="Weight is CTFtime's rating, not a difficulty score. Unrated events are excluded when you filter by rating."><View style={wrap}>{RATINGS.map((r) => <Chip key={r.k} label={r.label} selected={minW === r.k} onPress={() => setMinW(r.k)} color={C.pink} />)}</View></Group>
          <Group title="Sort by"><View style={wrap}>{SORTS.map((s) => <Chip key={s.k} label={s.label} selected={sort === s.k} onPress={() => setSort(s.k)} color={C.amber} />)}</View></Group>
          <NeonButton label="Show results" icon="checkmark" onPress={() => setSheet(false)} variant="lime" />
        </ScrollView>
      </Sheet>
    </Screen>
  );
}
const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const Group = ({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) => (<View style={{ gap: 8 }}><Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 1 }}>{title.toUpperCase()}</Text>{children}{note ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>{note}</Text> : null}</View>);
