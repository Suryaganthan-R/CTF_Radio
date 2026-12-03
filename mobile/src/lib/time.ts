const pad = (n: number) => String(n).padStart(2, '0');
export const localTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function splitDuration(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}
export const fmtDate = (iso: string, o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) => new Date(iso).toLocaleDateString(undefined, o);
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
export const fmtDateTime = (iso: string) => `${fmtDate(iso, { month: 'short', day: 'numeric' })} · ${fmtTime(iso)}`;
export const fmtUtc = (iso: string) => { const d = new Date(iso); return `${d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} · ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`; };

export function fmtDuration(startIso: string, finishIso: string) {
  const { d, h } = splitDuration(+new Date(finishIso) - +new Date(startIso));
  return d ? `${d}d${h ? ` ${h}h` : ''}` : `${h}h`;
}
export function timeAgo(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'never';
  const s = Math.max(0, Math.floor((now - +new Date(iso)) / 1000));
  if (s < 45) return 'just now'; if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`; return `${Math.round(s / 86400)}d ago`;
}
export function relativeUntil(iso: string, now = Date.now()) {
  const { d, h, m } = splitDuration(+new Date(iso) - now);
  if (d >= 2) return `in ${d} days`; if (d === 1) return `in 1d ${h}h`; if (h >= 1) return `in ${h}h ${m}m`; return `in ${Math.max(1, m)}m`;
}
export function liveStatus(e: { start: string; finish: string }, now = Date.now()): 'upcoming' | 'live' | 'completed' {
  return +new Date(e.start) > now ? 'upcoming' : +new Date(e.finish) >= now ? 'live' : 'completed';
}
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const REMINDER_OPTIONS = [{ m: 15, label: '15 min' }, { m: 60, label: '1 hour' }, { m: 180, label: '3 hours' }, { m: 1440, label: '1 day' }, { m: 4320, label: '3 days' }];
