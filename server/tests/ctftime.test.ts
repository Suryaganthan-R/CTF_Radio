import { describe, it, expect, vi } from 'vitest';
import { ctftimeEventSchema } from '../src/services/ctftime/schemas.js';
import { normalizeEvent, normalizeUrl, hashEvent } from '../src/services/ctftime/normalize.js';
import { ctftimeGet, CtftimeError } from '../src/services/ctftime/client.js';
import { ingest, runSync, syncStatus } from '../src/services/ctftime/sync.js';
import { CtfEvent, SyncRun } from '../src/db/models/index.js';
import { fixture, useDb } from './helpers.js';

const real = [...fixture<any[]>('ctftime-upcoming'), ...fixture<any[]>('ctftime-past')];

describe('CTFtime schema + normalization (recorded real responses)', () => {
  it('validates every recorded real event', () => {
    for (const e of real) expect(ctftimeEventSchema.safeParse(e).success, e.title).toBe(true);
  });
  it('maps unrated weight 0.00 to null and keeps real ratings', () => {
    const unrated = real.find((e) => e.weight === 0)!; const rated = real.find((e) => e.weight > 0)!;
    expect(normalizeEvent(ctftimeEventSchema.parse(unrated)).weight).toBeNull();
    expect(normalizeEvent(ctftimeEventSchema.parse(rated)).weight).toBe(rated.weight);
  });
  it('turns blank location/logo into null and fixes the double-slash logo URL', () => {
    const e = real.find((x) => x.logo.includes('//media'))!;
    const n = normalizeEvent(ctftimeEventSchema.parse({ ...e, location: '' }));
    expect(n.location).toBeNull();
    expect(n.logo).toMatch(/^https:\/\/ctftime\.org\/media\//);
    expect(normalizeEvent(ctftimeEventSchema.parse({ ...e, logo: '' })).logo).toBeNull();
  });
  it('rejects non-http(s) URLs', () => {
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeUrl('/media/x.png')).toBe('https://ctftime.org/media/x.png');
  });
  it('hash changes only when content changes', () => {
    const n = normalizeEvent(ctftimeEventSchema.parse(real[0]));
    expect(hashEvent(n)).toBe(hashEvent({ ...n }));
    expect(hashEvent({ ...n, title: n.title + '!' })).not.toBe(hashEvent(n));
  });
});

describe('CTFtime client resilience', () => {
  const res = (status: number, body: unknown = [], headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
  const fast = { baseDelayMs: 1, minGapMs: 0 };
  it('retries 5xx with backoff then succeeds', async () => {
    const f = vi.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(502)).mockResolvedValueOnce(res(200, [1]));
    const r = await ctftimeGet('/events/', {}, { ...fast, fetchImpl: f });
    expect(r.data).toEqual([1]); expect(r.attempts).toBe(3); expect(f).toHaveBeenCalledTimes(3);
  });
  it('honours 429 Retry-After and eventually fails after max attempts', async () => {
    const f = vi.fn().mockImplementation(async () => res(429, {}, { 'retry-after': '0' }));
    await expect(ctftimeGet('/events/', {}, { ...fast, fetchImpl: f, maxAttempts: 3 })).rejects.toBeInstanceOf(CtftimeError);
    expect(f).toHaveBeenCalledTimes(3);
  });
  it('does not retry 4xx', async () => {
    const f = vi.fn().mockResolvedValue(res(404));
    await expect(ctftimeGet('/events/9/', {}, { ...fast, fetchImpl: f })).rejects.toMatchObject({ retryable: false, status: 404 });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('times out hung requests', async () => {
    const f = vi.fn().mockImplementation((_u: string, o: RequestInit) => new Promise((_r, rej) => o.signal!.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))));
    await expect(ctftimeGet('/events/', {}, { ...fast, fetchImpl: f, timeoutMs: 20, maxAttempts: 2 })).rejects.toThrow(/timeout/);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('treats invalid JSON as a retryable failure', async () => {
    const f = vi.fn().mockResolvedValueOnce(new Response('<html>', { status: 200 })).mockResolvedValueOnce(res(200, [2]));
    expect((await ctftimeGet('/x', {}, { ...fast, fetchImpl: f })).data).toEqual([2]);
  });
});

describe('event synchronization', () => {
  useDb();
  it('inserts real events, then re-sync creates no duplicates and reports unchanged', async () => {
    const a = await ingest(real);
    expect(a.invalid).toBe(0); expect(a.inserted).toBe(await CtfEvent.countDocuments());
    const b = await ingest(real);
    expect(b.inserted).toBe(0); expect(b.updated).toBe(0); expect(b.unchanged).toBe(a.inserted + a.updated + a.unchanged);
    expect(await CtfEvent.countDocuments()).toBe(new Set(real.map((e) => e.id)).size);
  });
  it('detects upstream changes and updates in place', async () => {
    await ingest(real);
    const mutated = real.map((e, i) => (i === 0 ? { ...e, title: 'Renamed CTF', start: '2031-01-01T00:00:00+00:00', finish: '2031-01-02T00:00:00+00:00' } : e));
    const r = await ingest(mutated);
    expect(r.updated).toBe(1); expect(r.changed[0]!.scheduleChanged).toBe(true);
    expect((await CtfEvent.findOne({ ctftimeId: real[0].id }))!.title).toBe('Renamed CTF');
  });
  it('counts and skips malformed records instead of hiding or guessing', async () => {
    const r = await ingest([...real.slice(0, 2), { id: 'x', title: '' }, null, { id: 5, title: 'no dates' }]);
    expect(r.invalid).toBe(3); expect(r.inserted).toBe(2);
  });
  it('runSync records a failed run and marks data stale when CTFtime is down', async () => {
    const r = await runSync('manual', { fetchImpl: async () => new Response('', { status: 503 }), baseDelayMs: 1, minGapMs: 0, maxAttempts: 2 });
    expect(r.ok).toBe(false); expect(r.error).toMatch(/503/);
    const s = await syncStatus();
    expect(s.stale).toBe(true); expect(s.lastSuccessAt).toBeNull(); expect(s.lastError).toMatch(/503/);
    expect((await SyncRun.findOne())!.ok).toBe(false);
  });
  it('runSync succeeds with a mocked HTTP layer returning recorded payloads', async () => {
    const r = await runSync('manual', { fetchImpl: async () => new Response(JSON.stringify(real.slice(0, 5)), { status: 200 }), minGapMs: 0 });
    expect(r.ok).toBe(true); expect(await CtfEvent.countDocuments()).toBe(5);
    expect((await syncStatus()).stale).toBe(false);
  });
});
