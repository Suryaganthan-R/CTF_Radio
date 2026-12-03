import { createHash } from 'node:crypto';
import type { CtftimeEvent } from './schemas.js';

const blankToNull = (s?: string | null) => {
  const t = (s ?? '').trim();
  return t.length ? t : null;
};

export function normalizeUrl(u?: string | null, base = 'https://ctftime.org'): string | null {
  let t = blankToNull(u);
  if (!t) return null;
  if (t.startsWith('/')) t = base + t;
  t = t.replace(/^(https?:\/\/[^/]+)\/\/+/, '$1/'); // CTFtime returns "ctftime.org//media/..."
  try {
    const url = new URL(t);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export interface NormalizedEvent {
  ctftimeId: number; ctfId: number | null; title: string; description: string;
  start: Date; finish: Date; format: string | null; formatId: number | null;
  onsite: boolean; location: string | null; organizers: { id: number; name: string }[];
  url: string | null; ctftimeUrl: string; logo: string | null;
  weight: number | null; participants: number | null;
  restrictions: string | null; prizes: string | null; liveFeed: string | null;
}

export function normalizeEvent(e: CtftimeEvent): NormalizedEvent {
  return {
    ctftimeId: e.id,
    ctfId: e.ctf_id ?? null,
    title: e.title.trim(),
    description: (e.description ?? '').trim(),
    start: new Date(e.start),
    finish: new Date(e.finish),
    format: blankToNull(e.format),
    formatId: e.format_id ?? null,
    onsite: e.onsite,
    location: blankToNull(e.location),
    organizers: (e.organizers ?? []).map((o) => ({ id: o.id, name: o.name.trim() })),
    url: normalizeUrl(e.url),
    ctftimeUrl: normalizeUrl(e.ctftime_url) ?? `https://ctftime.org/event/${e.id}/`,
    logo: normalizeUrl(e.logo),
    // CTFtime reports 0.00 for events that have no rating (yet). That is "unavailable", not a real zero.
    weight: typeof e.weight === 'number' && e.weight > 0 ? e.weight : null,
    participants: e.participants ?? null,
    restrictions: blankToNull(e.restrictions),
    prizes: blankToNull(e.prizes),
    liveFeed: blankToNull(e.live_feed),
  };
}

export function hashEvent(n: NormalizedEvent): string {
  return createHash('sha1').update(JSON.stringify({ ...n, start: +n.start, finish: +n.finish })).digest('hex');
}
