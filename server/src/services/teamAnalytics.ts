/** Pure aggregation over a team's recorded results (ascending by date). Everything here is derived from what the team entered. */
interface Row {
  _id: unknown; eventTitle: string; eventDate: Date; place: number | null; totalTeams: number | null; score: number | null; ratingPoints: number | null;
  solved: number | null; totalChallenges: number | null; categories?: { category: string; solved: number }[]; players?: { _id: unknown; username?: string; avatarUrl?: string | null }[];
}
const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
/** Percentile = share of the field the team beat (100 = won, ~0 = last). Only defined when both place and field size are known. */
const beat = (r: Row) => (r.place != null && r.totalTeams != null && r.totalTeams > 1 ? round(((r.totalTeams - r.place) / (r.totalTeams - 1)) * 100) : null);

export function buildAnalytics(rows: Row[]) {
  const placed = rows.filter((r) => r.place != null);
  const places = placed.map((r) => r.place!);
  const pct = rows.map(beat).filter((v): v is number => v != null);
  const best = placed.length ? placed.reduce((a, b) => (b.place! < a.place! ? b : a)) : null;
  const sum = (f: (r: Row) => number | null) => rows.reduce((t, r) => t + (f(r) ?? 0), 0);

  const timeline = rows.map((r) => ({ id: String(r._id), eventTitle: r.eventTitle, date: r.eventDate, place: r.place, totalTeams: r.totalTeams, percentile: beat(r), score: r.score, ratingPoints: r.ratingPoints, solved: r.solved, totalChallenges: r.totalChallenges }));

  const years = new Map<number, Row[]>();
  for (const r of rows) { const y = new Date(r.eventDate).getUTCFullYear(); years.set(y, [...(years.get(y) ?? []), r]); }
  const byYear = [...years.entries()].sort((a, b) => b[0] - a[0]).map(([year, rs]) => {
    const ps = rs.filter((r) => r.place != null).map((r) => r.place!);
    return { year, events: rs.length, bestPlace: ps.length ? Math.min(...ps) : null, avgPlace: ps.length ? round(avg(ps)!) : null, ratingPoints: round(rs.reduce((t, r) => t + (r.ratingPoints ?? 0), 0), 2), podiums: ps.filter((p) => p <= 3).length };
  });

  const cats = new Map<string, { solved: number; events: number }>();
  for (const r of rows) for (const c of r.categories ?? []) { const e = cats.get(c.category) ?? { solved: 0, events: 0 }; e.solved += c.solved; e.events += 1; cats.set(c.category, e); }
  const categories = [...cats.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.solved - a.solved);

  const players = new Map<string, { id: string; username: string; avatarUrl: string | null; events: number }>();
  for (const r of rows) for (const p of r.players ?? []) { if (!p?.username) continue; const k = String(p._id); const e = players.get(k) ?? { id: k, username: p.username, avatarUrl: p.avatarUrl ?? null, events: 0 }; e.events += 1; players.set(k, e); }

  // Trend: average "share of field beaten" over the latest 3 events vs the 3 before them (needs 4+ events with a known field size).
  const ps = rows.map(beat).filter((v): v is number => v != null);
  let trend: 'improving' | 'declining' | 'steady' | null = null; let trendDelta: number | null = null;
  if (ps.length >= 4) {
    const recent = ps.slice(-3), before = ps.slice(-6, -3);
    trendDelta = round(avg(recent)! - avg(before)!);
    trend = trendDelta >= 5 ? 'improving' : trendDelta <= -5 ? 'declining' : 'steady';
  }

  return {
    summary: {
      events: rows.length, withPlace: placed.length,
      bestPlace: best?.place ?? null, bestEvent: best ? { title: best.eventTitle, date: best.eventDate, place: best.place, totalTeams: best.totalTeams } : null,
      avgPlace: places.length ? round(avg(places)!) : null, medianPlace: places.length ? median(places) : null,
      podiums: places.filter((p) => p <= 3).length, top10: places.filter((p) => p <= 10).length,
      top10Percent: pct.length ? pct.filter((p) => p >= 90).length : null,
      avgPercentile: pct.length ? round(avg(pct)!) : null,
      totalScore: round(sum((r) => r.score), 2), totalSolved: sum((r) => r.solved), ratingPoints: round(sum((r) => r.ratingPoints), 2),
      firstEvent: rows[0]?.eventDate ?? null, lastEvent: rows.at(-1)?.eventDate ?? null,
    },
    trend: { direction: trend, delta: trendDelta },
    timeline, byYear, categories,
    strongestCategory: categories[0]?.category ?? null, weakestCategory: categories.length > 1 ? categories.at(-1)!.category : null,
    players: [...players.values()].sort((a, b) => b.events - a.events).slice(0, 20),
  };
}
