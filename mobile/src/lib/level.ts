import type { Stats } from './types';
/** Activity-based level. Derived only from system-verified counts; it is NOT a skill rating or CTFtime rank. */
export function activityPoints(s: Stats) { return s.savedEvents * 5 + s.participated * 30 + s.writeups * 50 + s.teams * 20 + s.posts * 10 + s.comments * 3 + s.currentStreak * 5; }
export function levelOf(points: number) { const level = Math.floor(Math.sqrt(points / 25)) + 1; const base = 25 * (level - 1) ** 2; const next = 25 * level ** 2; return { level, base, next, progress: (points - base) / (next - base) }; }
