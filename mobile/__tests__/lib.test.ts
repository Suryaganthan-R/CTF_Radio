import { splitDuration, liveStatus, timeAgo, relativeUntil, dayKey, addDays } from '@/lib/time';
import { activityPoints, levelOf } from '@/lib/level';
import { highlight } from '@/components/Markdown';

describe('time utils', () => {
  it('splits durations', () => expect(splitDuration(((12 * 24 + 4) * 3600 + 17 * 60 + 32) * 1000)).toEqual({ d: 12, h: 4, m: 17, s: 32 }));
  it('never returns negative parts', () => expect(splitDuration(-5000)).toEqual({ d: 0, h: 0, m: 0, s: 0 }));
  it('classifies live/upcoming/completed from timestamps', () => {
    const now = Date.parse('2026-12-03T12:00:00Z');
    expect(liveStatus({ start: '2026-12-04T00:00:00Z', finish: '2026-12-05T00:00:00Z' }, now)).toBe('upcoming');
    expect(liveStatus({ start: '2026-12-03T00:00:00Z', finish: '2026-12-05T00:00:00Z' }, now)).toBe('live');
    expect(liveStatus({ start: '2026-12-01T00:00:00Z', finish: '2026-12-02T00:00:00Z' }, now)).toBe('completed');
  });
  it('formats relative times honestly', () => {
    const now = Date.parse('2026-12-03T12:00:00Z');
    expect(timeAgo(null, now)).toBe('never');
    expect(timeAgo('2026-12-03T11:30:00Z', now)).toBe('30m ago');
    expect(relativeUntil('2026-12-03T14:05:00Z', now)).toBe('in 2h 5m');
    expect(relativeUntil('2026-12-10T12:00:00Z', now)).toBe('in 7 days');
  });
  it('day keys are local and stable across DST-sized steps', () => { const d = new Date(2026, 2, 8); expect(dayKey(addDays(d, 1))).toBe('2026-03-09'); });
});

describe('activity level', () => {
  const zero = { savedEvents: 0, participated: 0, writeups: 0, teams: 0, posts: 0, comments: 0, currentStreak: 0, longestStreak: 0 };
  it('is derived only from verified counts', () => { expect(activityPoints(zero)).toBe(0); expect(activityPoints({ ...zero, writeups: 2, participated: 1 })).toBe(130); });
  it('starts at level 1 and rises monotonically', () => { expect(levelOf(0).level).toBe(1); expect(levelOf(25).level).toBe(2); expect(levelOf(100).level).toBeGreaterThan(levelOf(30).level); expect(levelOf(30).progress).toBeGreaterThanOrEqual(0); expect(levelOf(30).progress).toBeLessThan(1); });
});

describe('code highlighter', () => {
  it('tokenizes comments, strings, numbers, keywords and calls', () => {
    const [line] = highlight('def f(x): return "a" + 0x1f  # note');
    const by = (t: string) => line!.find((x) => x.t === t)?.c;
    expect(by('def')).toBe('#C084FC'); expect(by('"a"')).toBe('#39FF88'); expect(by('0x1f')).toBe('#FBBF24'); expect(by('# note')).toBe('#6B7280'); expect(by('f')).toBe('#38BDF8');
  });
  it('keeps line count and never drops characters', () => {
    const code = 'a = 1\nprint("x")\n// c';
    const out = highlight(code); expect(out).toHaveLength(3); expect(out.map((l) => l.map((t) => t.t).join('')).join('\n')).toBe(code);
  });
});
