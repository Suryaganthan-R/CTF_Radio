import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { CATEGORY_KEYS, CATEGORY_META, C } from '@/theme/colors';
import { Chip, EmptyState, ErrorState, Skeleton } from './ui';
import { WriteupCard } from './Social';
import { SearchInput, useDebounced } from './SearchInput';
import { flat, useWriteups } from '@/hooks/queries';
import type { Writeup } from '@/lib/types';

const DIFFS = ['beginner', 'intermediate', 'advanced', 'insane'] as const;
/** Searchable writeup list used by the Learning Hub and the Community tab. */
export function useWriteupFilters() {
  const [q, setQ] = useState(''); const [cat, setCat] = useState<string | undefined>(); const [diff, setDiff] = useState<string | undefined>(); const [sort, setSort] = useState<'new' | 'top'>('new');
  const dq = useDebounced(q.trim());
  const query = useWriteups({ q: dq || undefined, category: cat, difficulty: diff, sort, limit: 15 });
  return { q, setQ, cat, setCat, diff, setDiff, sort, setSort, dq, query, items: flat<Writeup>(query.data) };
}
export function WriteupFilters({ f }: { f: ReturnType<typeof useWriteupFilters> }) {
  return (
    <View style={{ gap: 10 }}>
      <SearchInput value={f.q} onChangeText={f.setQ} placeholder="Search by CTF, challenge or tag…" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="All categories" selected={!f.cat} onPress={() => f.setCat(undefined)} />
        {CATEGORY_KEYS.map((k) => <Chip key={k} label={CATEGORY_META[k].label} selected={f.cat === k} onPress={() => f.setCat(f.cat === k ? undefined : k)} color={CATEGORY_META[k].color} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {DIFFS.map((d) => <Chip key={d} label={d[0]!.toUpperCase() + d.slice(1)} selected={f.diff === d} onPress={() => f.setDiff(f.diff === d ? undefined : d)} color={C.amber} />)}
        <Chip label="Top rated" icon="trending-up" selected={f.sort === 'top'} onPress={() => f.setSort(f.sort === 'top' ? 'new' : 'top')} color={C.pink} />
      </ScrollView>
    </View>
  );
}
export function WriteupResults({ f }: { f: ReturnType<typeof useWriteupFilters> }) {
  if (f.query.isLoading) return <View style={{ gap: 10 }}><Skeleton h={130} r={20} /><Skeleton h={130} r={20} /></View>;
  if (f.query.error && !f.items.length) return <ErrorState error={f.query.error} onRetry={() => void f.query.refetch()} />;
  if (!f.items.length) return <EmptyState icon="document-text-outline" title={f.dq || f.cat || f.diff ? 'No writeups match' : 'No writeups yet'} body="Writeups are written by the community. Share what you learned from a challenge you solved." />;
  return <View style={{ gap: 12 }}>{f.items.map((w, i) => <WriteupCard key={w.id} w={w} index={i} />)}</View>;
}
