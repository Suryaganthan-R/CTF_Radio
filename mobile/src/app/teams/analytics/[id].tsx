import React from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { api } from '@/lib/api';
import { C, CATEGORY_META } from '@/theme/colors';
import { Avatar, EmptyState, ErrorState, FadeUp, Glass, Icon, NeonButton, Press, Screen, SectionHeader, Skeleton, Tag, type IconName } from '@/components/ui';
import { Header } from '@/components/Header';
import { useTeam, useTeamAnalytics, useTeamResults } from '@/hooks/queries';
import { toast } from '@/store/toast';
import type { TeamAnalytics } from '@/lib/types';

const fmtDate = (d: string) => new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const ord = (n: number | null) => (n == null ? '—' : `#${n}`);

function Tile({ label, value, sub, color, icon }: { label: string; value: string; sub?: string; color: string; icon: IconName }) {
  return (
    <Glass style={{ flex: 1, minWidth: '45%', padding: 14, gap: 4 }}>
      <Icon name={icon} size={18} color={color} />
      <Text style={{ color: C.text, fontFamily: 'Orbitron_700Bold', fontSize: 22 }}>{value}</Text>
      <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{label}</Text>
      {sub ? <Text numberOfLines={1} style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 11 }}>{sub}</Text> : null}
    </Glass>
  );
}

/** Share of the field the team beat at each event (100 = won). Only events with both place and field size can be plotted. */
function PercentileChart({ points }: { points: { date: string; percentile: number }[] }) {
  if (points.length < 2) return <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>Add the place and number of teams for at least two events to see your progress curve.</Text>;
  const W = 300, H = 120, px = 24, py = 14;
  const x = (i: number) => px + (i / (points.length - 1)) * (W - px * 2);
  const y = (p: number) => H - py - (p / 100) * (H - py * 2);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.percentile).toFixed(1)}`).join(' ');
  return (
    <View accessibilityLabel={`Progress chart across ${points.length} events`}>
      <Svg width="100%" height={H + 6} viewBox={`0 0 ${W} ${H + 6}`}>
        {[0, 50, 100].map((g) => <React.Fragment key={g}><Line x1={px} x2={W - px} y1={y(g)} y2={y(g)} stroke={C.line} strokeWidth={1} strokeDasharray="3 4" /><SvgText x={0} y={y(g) + 3} fill={C.mute} fontSize={9}>{g}</SvgText></React.Fragment>)}
        <Path d={d} stroke={C.green} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <Circle key={i} cx={x(i)} cy={y(p.percentile)} r={3.5} fill={C.void} stroke={C.lime} strokeWidth={2} />)}
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: C.mute, fontSize: 11, fontFamily: 'Inter_400Regular' }}>{fmtDate(points[0]!.date)}</Text><Text style={{ color: C.mute, fontSize: 11, fontFamily: 'Inter_400Regular' }}>% of field beaten · higher is better</Text><Text style={{ color: C.mute, fontSize: 11, fontFamily: 'Inter_400Regular' }}>{fmtDate(points.at(-1)!.date)}</Text></View>
    </View>
  );
}

function Dashboard({ a }: { a: TeamAnalytics }) {
  const s = a.summary; const maxCat = Math.max(1, ...a.categories.map((c) => c.solved));
  const pts = a.timeline.filter((t) => t.percentile != null).map((t) => ({ date: t.date, percentile: t.percentile! }));
  const trend = a.trend.direction;
  return (
    <>
      <FadeUp style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Tile label="CTFs played" value={String(s.events)} sub={s.firstEvent ? `since ${fmtDate(s.firstEvent)}` : undefined} color={C.lime} icon="flag" />
        <Tile label="Best place" value={ord(s.bestPlace)} sub={s.bestEvent ? s.bestEvent.title : undefined} color={C.amber} icon="trophy" />
        <Tile label="Average place" value={s.avgPlace != null ? `#${s.avgPlace}` : '—'} sub={s.medianPlace != null ? `median #${s.medianPlace}` : undefined} color={C.blue} icon="podium-outline" />
        <Tile label="Podium finishes" value={String(s.podiums)} sub={`${s.top10} top-10`} color={C.pink} icon="medal-outline" />
        <Tile label="Avg. share of field beaten" value={s.avgPercentile != null ? `${s.avgPercentile}%` : '—'} color={C.green} icon="speedometer-outline" />
        <Tile label="CTF rating points" value={String(s.ratingPoints)} sub={`${s.totalSolved} challenges solved`} color={C.purple} icon="star-outline" />
      </FadeUp>

      <FadeUp i={1}>
        <SectionHeader title="Progress" icon="trending-up" accent={C.green} />
        <Glass style={{ padding: 14, gap: 10 }}>
          {trend ? <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Tag label={trend === 'improving' ? 'Improving' : trend === 'declining' ? 'Slipping' : 'Steady'} color={trend === 'improving' ? C.green : trend === 'declining' ? C.red : C.amber} icon={trend === 'improving' ? 'arrow-up' : trend === 'declining' ? 'arrow-down' : 'remove'} /><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12, flex: 1 }}>Last 3 events vs the 3 before: {a.trend.delta! > 0 ? '+' : ''}{a.trend.delta} pts</Text></View> : null}
          <PercentileChart points={pts} />
        </Glass>
      </FadeUp>

      {a.categories.length ? (
        <FadeUp i={2}>
          <SectionHeader title="Challenges solved by category" icon="grid" accent={C.blue} />
          <Glass style={{ padding: 14, gap: 10 }}>
            {a.categories.map((c) => (
              <View key={c.category} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{CATEGORY_META[c.category].full}{c.category === a.strongestCategory ? '  · strongest' : c.category === a.weakestCategory ? '  · room to grow' : ''}</Text><Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{c.solved}</Text></View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: C.raised, overflow: 'hidden' }}><View style={{ height: 8, width: `${Math.max(4, (c.solved / maxCat) * 100)}%`, borderRadius: 4, backgroundColor: CATEGORY_META[c.category].color }} /></View>
              </View>))}
          </Glass>
        </FadeUp>
      ) : null}

      {a.byYear.length ? (
        <FadeUp i={3}>
          <SectionHeader title="Season by season" icon="calendar" accent={C.amber} />
          <Glass style={{ padding: 14, gap: 8 }}>
            <View style={{ flexDirection: 'row' }}>{['Year', 'CTFs', 'Best', 'Avg', 'Podiums'].map((h, i) => <Text key={h} style={{ flex: i === 0 ? 1.2 : 1, color: C.mute, fontFamily: 'Inter_600SemiBold', fontSize: 11 }}>{h.toUpperCase()}</Text>)}</View>
            {a.byYear.map((y) => <View key={y.year} style={{ flexDirection: 'row' }}>{[String(y.year), String(y.events), ord(y.bestPlace), y.avgPlace != null ? `#${y.avgPlace}` : '—', String(y.podiums)].map((v, i) => <Text key={i} style={{ flex: i === 0 ? 1.2 : 1, color: i === 0 ? C.text : C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>{v}</Text>)}</View>)}
          </Glass>
        </FadeUp>
      ) : null}

      {a.players.length ? (
        <FadeUp i={4}>
          <SectionHeader title="Who showed up" icon="people" accent={C.purple} />
          {a.players.map((p) => (
            <Press key={p.id} onPress={() => router.push({ pathname: '/profile/[username]', params: { username: p.username } })} style={{ marginBottom: 8 }}>
              <Glass style={{ padding: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar name={p.username} uri={p.avatarUrl} size={34} /><Text style={{ flex: 1, color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{p.username}</Text><Tag label={`${p.events} CTF${p.events === 1 ? '' : 's'}`} color={C.green} /></Glass>
            </Press>))}
        </FadeUp>
      ) : null}
    </>
  );
}

export default function TeamAnalyticsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const qc = useQueryClient();
  const team = useTeam(id); const an = useTeamAnalytics(id); const res = useTeamResults(id);
  const t = team.data?.team; const mgr = t?.membership?.status === 'active' && (t.membership.role === 'owner' || t.membership.role === 'admin');
  const refresh = () => { void an.refetch(); void res.refetch(); };
  const del = (rid: string, title: string) => Alert.alert('Delete result?', `Remove "${title}" from the team history?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => { try { await api(`/teams/${id}/results/${rid}`, { method: 'DELETE' }); await qc.invalidateQueries({ queryKey: ['team', id] }); toast.success('Result removed'); } catch (e) { toast.error((e as Error).message); } } },
  ]);
  const items = res.data?.items ?? [];
  return (
    <Screen>
      <Header title="Team analytics" subtitle={t?.name} right={mgr ? [{ icon: 'add-circle-outline', label: 'Add result', onPress: () => router.push({ pathname: '/teams/result/[id]', params: { id } }) }] : undefined} />
      {an.isLoading ? <View style={{ padding: 16, gap: 12 }}><Skeleton h={120} r={20} /><Skeleton h={180} r={20} /></View> : an.error || !an.data ? <ErrorState error={an.error ?? new Error('Could not load analytics')} onRetry={refresh} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 90 }} refreshControl={<RefreshControl refreshing={an.isRefetching} onRefresh={refresh} tintColor={C.purple} />}>
          {an.data.analytics.summary.events === 0 ? (
            <EmptyState icon="stats-chart-outline" title="No history yet" body={mgr ? 'Record the CTFs your team played, with the place you finished, to unlock progress charts and stats.' : 'This team has not recorded any CTF results yet.'} action={mgr ? { label: 'Add first result', onPress: () => router.push({ pathname: '/teams/result/[id]', params: { id } }) } : undefined} />
          ) : <Dashboard a={an.data.analytics} />}

          {items.length ? (
            <View>
              <SectionHeader title="Participation history" icon="time" accent={C.lime} />
              {items.map((r) => (
                <Glass key={r.id} style={{ padding: 12, marginBottom: 8, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ minWidth: 54, paddingVertical: 6, borderRadius: 12, alignItems: 'center', backgroundColor: r.place != null && r.place <= 3 ? 'rgba(251,191,36,0.18)' : C.raised, borderWidth: 1, borderColor: r.place != null && r.place <= 3 ? C.amber : C.line }}><Text style={{ color: r.place != null && r.place <= 3 ? C.amber : C.text, fontFamily: 'Orbitron_700Bold', fontSize: 15 }}>{ord(r.place)}</Text>{r.totalTeams ? <Text style={{ color: C.mute, fontSize: 10, fontFamily: 'Inter_400Regular' }}>of {r.totalTeams}</Text> : null}</View>
                    <Press disabled={!r.eventId} haptic={false} onPress={() => r.eventId && router.push({ pathname: '/event/[id]', params: { id: r.eventId } })} style={{ flex: 1 }}><Text numberOfLines={2} style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{r.eventTitle}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{fmtDate(r.eventDate)}</Text></Press>
                    {mgr ? <View style={{ flexDirection: 'row', gap: 6 }}><Press onPress={() => router.push({ pathname: '/teams/result/[id]', params: { id, rid: r.id } })} accessibilityLabel="Edit result"><Icon name="create-outline" size={22} color={C.soft} /></Press><Press onPress={() => del(r.id, r.eventTitle)} accessibilityLabel="Delete result"><Icon name="trash-outline" size={22} color={C.red} /></Press></View> : null}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    {r.score != null ? <Tag label={`${r.score} pts`} color={C.blue} /> : null}
                    {r.ratingPoints != null ? <Tag label={`+${r.ratingPoints} rating`} color={C.purple} /> : null}
                    {r.solved != null ? <Tag label={`${r.solved}${r.totalChallenges ? `/${r.totalChallenges}` : ''} solved`} color={C.green} /> : null}
                    {r.categories.map((c) => <Tag key={c.category} label={`${CATEGORY_META[c.category].label} ${c.solved}`} color={CATEGORY_META[c.category].color} />)}
                  </View>
                  {r.players.length ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Played: {r.players.map((p) => p.username).join(', ')}</Text> : null}
                  {r.notes ? <Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{r.notes}</Text> : null}
                </Glass>))}
            </View>
          ) : null}
          <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11, textAlign: 'center' }}>Results are entered by the team captain and admins. They are team-reported, not verified by CTFtime.</Text>
        </ScrollView>
      )}
      {mgr ? <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24 }}><NeonButton label="Add CTF result" icon="add" variant="lime" onPress={() => router.push({ pathname: '/teams/result/[id]', params: { id } })} /></View> : null}
    </Screen>
  );
}
