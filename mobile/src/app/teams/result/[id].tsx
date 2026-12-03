import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { C, CATEGORY_META, type CategoryKey } from '@/theme/colors';
import { Chip, Field, Glass, NeonButton, Press, Screen, Skeleton } from '@/components/ui';
import { Header } from '@/components/Header';
import { CategoryPicker } from '@/components/CategoryPicker';
import { useDebounced } from '@/components/SearchInput';
import { useEventList, useTeamMembers, useTeamResults } from '@/hooks/queries';
import { toast } from '@/store/toast';
import type { CtfEvent, TeamResultT } from '@/lib/types';
import * as H from '@/lib/haptics';

const num = (s: string, int = false) => { const t = s.trim(); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? (int ? Math.floor(n) : n) : NaN; };
const isoDay = (d: string | Date) => new Date(d).toISOString().slice(0, 10);

export default function ResultForm() {
  const { id, rid } = useLocalSearchParams<{ id: string; rid?: string }>();
  const results = useTeamResults(id);
  const existing = rid ? results.data?.items.find((r) => r.id === rid) : undefined;
  if (rid && results.isLoading) return <Screen padTop={false} style={{ paddingTop: 12 }}><Header title="Edit result" /><View style={{ padding: 16 }}><Skeleton h={300} r={20} /></View></Screen>;
  return <Form teamId={id} existing={existing} />;
}

function Form({ teamId, existing }: { teamId: string; existing?: TeamResultT }) {
  const qc = useQueryClient(); const members = useTeamMembers(teamId);
  const [title, setTitle] = useState(existing?.eventTitle ?? ''); const [date, setDate] = useState(existing ? isoDay(existing.eventDate) : '');
  const [eventId, setEventId] = useState<string | null>(existing?.eventId ?? null);
  const [place, setPlace] = useState(existing?.place?.toString() ?? ''); const [total, setTotal] = useState(existing?.totalTeams?.toString() ?? '');
  const [score, setScore] = useState(existing?.score?.toString() ?? ''); const [rating, setRating] = useState(existing?.ratingPoints?.toString() ?? '');
  const [solved, setSolved] = useState(existing?.solved?.toString() ?? ''); const [challenges, setChallenges] = useState(existing?.totalChallenges?.toString() ?? '');
  const [cats, setCats] = useState<CategoryKey[]>(existing?.categories.map((c) => c.category) ?? []);
  const [catSolved, setCatSolved] = useState<Record<string, string>>(Object.fromEntries((existing?.categories ?? []).map((c) => [c.category, String(c.solved)])));
  const [players, setPlayers] = useState<string[]>(existing?.players.map((p) => p.id) ?? []); const [notes, setNotes] = useState(existing?.notes ?? '');
  const [busy, setBusy] = useState(false);

  const dq = useDebounced(title.trim(), 350);
  const search = useEventList({ status: 'completed', q: dq }, !eventId && dq.length >= 3);
  const suggestions = useMemo(() => (eventId ? [] : search.events.slice(0, 5)), [eventId, search.events]);
  const pick = (e: CtfEvent) => { setEventId(e.id); setTitle(e.title); setDate(isoDay(e.start)); H.tap(); };
  const active = (members.data?.items ?? []).filter((m) => m.status === 'active');

  const submit = async () => {
    const p = num(place, true), tt = num(total, true), sc = num(score), rp = num(rating), sv = num(solved, true), ch = num(challenges, true);
    if ([p, tt, sc, rp, sv, ch].some((v) => Number.isNaN(v))) return void toast.error('Numbers must be 0 or more (no letters)');
    if (title.trim().length < 2) return void toast.error('Enter the CTF name');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(+new Date(date))) return void toast.error('Date must look like 2025-03-21');
    if (p === 0 || tt === 0 || ch === 0) return void toast.error('Place, number of teams and total challenges must be at least 1');
    if (p != null && tt != null && p > tt) return void toast.error('Your place cannot be worse than the number of teams');
    const categories = cats.map((c) => ({ category: c, solved: num(catSolved[c] ?? '', true) ?? 0 }));
    if (categories.some((c) => Number.isNaN(c.solved))) return void toast.error('Category solves must be numbers');
    const body = { eventId, eventTitle: title.trim(), eventDate: new Date(date + 'T00:00:00Z').toISOString(), place: p, totalTeams: tt, score: sc, ratingPoints: rp, solved: sv, totalChallenges: ch, categories, players, notes: notes.trim() };
    setBusy(true);
    try {
      if (existing) await api(`/teams/${teamId}/results/${existing.id}`, { method: 'PATCH', body }); else await api(`/teams/${teamId}/results`, { method: 'POST', body });
      await qc.invalidateQueries({ queryKey: ['team', teamId] }); H.success(); toast.success(existing ? 'Result updated' : 'Result saved'); router.back();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const label = (t: string) => <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5 }}>{t}</Text>;

  return (
    <Screen padTop={false} style={{ paddingTop: 12 }}>
      <Header title={existing ? 'Edit result' : 'Add CTF result'} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 80 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Field label="CTF name" icon="flag-outline" value={title} onChangeText={(t) => { setTitle(t); if (eventId) setEventId(null); }} placeholder="Start typing to find it on CTFtime…" maxLength={120} />
        {suggestions.length ? <View style={{ gap: 6 }}>{label('MATCHING PAST CTFS (TAP TO LINK)')}{suggestions.map((e) => <Press key={e.id} onPress={() => pick(e)}><Glass style={{ padding: 10 }}><Text numberOfLines={1} style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>{e.title}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{isoDay(e.start)}{e.participants ? ` · ${e.participants} teams` : ''}</Text></Glass></Press>)}</View> : null}
        {eventId ? <Text style={{ color: C.green, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Linked to a CTFtime event — name and date filled in.</Text> : null}
        <Field label="Date (YYYY-MM-DD)" icon="calendar-outline" value={date} onChangeText={setDate} placeholder="2025-03-21" keyboardType="numbers-and-punctuation" maxLength={10} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field containerStyle={{ flex: 1 }} label="Place" value={place} onChangeText={setPlace} keyboardType="number-pad" placeholder="12" maxLength={6} />
          <Field containerStyle={{ flex: 1 }} label="Teams in CTF" value={total} onChangeText={setTotal} keyboardType="number-pad" placeholder="480" maxLength={6} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field containerStyle={{ flex: 1 }} label="Score" value={score} onChangeText={setScore} keyboardType="decimal-pad" placeholder="1750" maxLength={12} />
          <Field containerStyle={{ flex: 1 }} label="CTFtime rating pts" value={rating} onChangeText={setRating} keyboardType="decimal-pad" placeholder="4.2" maxLength={8} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field containerStyle={{ flex: 1 }} label="Challenges solved" value={solved} onChangeText={setSolved} keyboardType="number-pad" placeholder="14" maxLength={4} />
          <Field containerStyle={{ flex: 1 }} label="Total challenges" value={challenges} onChangeText={setChallenges} keyboardType="number-pad" placeholder="40" maxLength={4} />
        </View>
        {label('CATEGORIES YOU SOLVED')}
        <CategoryPicker value={cats} onChange={setCats} />
        {cats.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{cats.map((c) => <Field key={c} containerStyle={{ width: '47%' }} label={`${CATEGORY_META[c].label} solved`} value={catSolved[c] ?? ''} onChangeText={(t) => setCatSolved((s) => ({ ...s, [c]: t.replace(/\D/g, '') }))} keyboardType="number-pad" maxLength={4} placeholder="0" />)}</View> : null}
        {label('WHO PLAYED')}
        {members.isLoading ? <Skeleton h={36} r={18} /> : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{active.map((m) => <Chip key={m.userId} label={m.username} selected={players.includes(m.userId)} onPress={() => setPlayers((p) => (p.includes(m.userId) ? p.filter((x) => x !== m.userId) : [...p, m.userId]))} />)}</View>}
        <Field label="Notes (optional)" value={notes} onChangeText={setNotes} multiline maxLength={500} placeholder="What went well? What would you do differently?" />
        <NeonButton label={existing ? 'Save changes' : 'Save result'} icon="checkmark" variant="lime" onPress={() => void submit()} loading={busy} />
      </ScrollView>
    </Screen>
  );
}
