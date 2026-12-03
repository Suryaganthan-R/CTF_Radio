import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';

export class CtftimeError extends Error {
  constructor(message: string, public retryable: boolean, public status?: number) { super(message); }
}

const MIN_GAP_MS = 1100; // be polite: serialize requests with a minimum gap
let lastRequestAt = 0;
let chain: Promise<unknown> = Promise.resolve();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface FetchOpts { timeoutMs?: number; maxAttempts?: number; baseDelayMs?: number; fetchImpl?: typeof fetch; minGapMs?: number }

async function once(url: string, o: FetchOpts): Promise<unknown> {
  const f = o.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), o.timeoutMs ?? 20_000);
  try {
    const res = await f(url, { signal: ctrl.signal, headers: { 'User-Agent': env.CTFTIME_USER_AGENT, Accept: 'application/json' } });
    if (res.status === 429 || res.status >= 500) {
      const ra = Number(res.headers.get('retry-after'));
      const err = new CtftimeError(`CTFtime responded ${res.status}`, true, res.status);
      (err as CtftimeError & { retryAfterMs?: number }).retryAfterMs = Number.isFinite(ra) && ra > 0 ? ra * 1000 : undefined;
      throw err;
    }
    if (!res.ok) throw new CtftimeError(`CTFtime responded ${res.status}`, false, res.status);
    try { return await res.json(); } catch { throw new CtftimeError('CTFtime returned invalid JSON', true); }
  } catch (e) {
    if (e instanceof CtftimeError) throw e;
    throw new CtftimeError(`CTFtime request failed: ${(e as Error).name === 'AbortError' ? 'timeout' : (e as Error).message}`, true);
  } finally {
    clearTimeout(t);
  }
}

/** GET with serialization (rate limit), timeout, retry and exponential backoff with jitter. */
export function ctftimeGet(path: string, query: Record<string, string | number> = {}, o: FetchOpts = {}): Promise<{ data: unknown; attempts: number }> {
  const run = async () => {
    const u = new URL(env.CTFTIME_BASE_URL.replace(/\/$/, '') + path);
    for (const [k, v] of Object.entries(query)) u.searchParams.set(k, String(v));
    const max = o.maxAttempts ?? 4;
    const gap = o.minGapMs ?? MIN_GAP_MS;
    for (let attempt = 1; ; attempt++) {
      const wait = lastRequestAt + gap - Date.now();
      if (wait > 0) await sleep(wait);
      lastRequestAt = Date.now();
      try {
        return { data: await once(u.toString(), o), attempts: attempt };
      } catch (e) {
        const err = e as CtftimeError & { retryAfterMs?: number };
        if (!err.retryable || attempt >= max) throw err;
        const delay = err.retryAfterMs ?? (o.baseDelayMs ?? 1000) * 2 ** (attempt - 1) * (0.75 + Math.random() * 0.5);
        logger.warn({ attempt, delay: Math.round(delay), reason: err.message }, 'ctftime retry');
        await sleep(delay);
      }
    }
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}
