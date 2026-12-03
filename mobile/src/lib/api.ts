import { API_URL } from './config';
import { secureDel, secureGet, secureSet } from './storage';
import type { Me, Session } from './types';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
  get isNetwork() { return this.code === 'network'; }
}

const K = { access: 'ctfradio.access', refresh: 'ctfradio.refresh' };
let accessToken: string | null = null;
let onSignedOut: (() => void) | null = null;
export const setSignedOutHandler = (fn: () => void) => { onSignedOut = fn; };

export async function loadSession() { accessToken = await secureGet(K.access); return { access: accessToken, refresh: await secureGet(K.refresh) }; }
export async function saveSession(s: Session) { accessToken = s.accessToken; await Promise.all([secureSet(K.access, s.accessToken), secureSet(K.refresh, s.refreshToken)]); }
export async function clearSession() { accessToken = null; await Promise.all([secureDel(K.access), secureDel(K.refresh)]); }
export const getRefreshToken = () => secureGet(K.refresh);

let refreshing: Promise<boolean> | null = null;
/** Single-flight refresh: concurrent 401s share one rotation (refresh tokens are single-use). */
function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const rt = await secureGet(K.refresh);
    if (!rt) return false;
    try {
      const res = await fetch(`${API_URL}/v1/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }) });
      if (!res.ok) { if (res.status === 401) return false; throw new Error('refresh failed'); }
      const body = (await res.json()) as { session: Session };
      await saveSession(body.session);
      return true;
    } catch { return false; }
  })().finally(() => { refreshing = null; });
  return refreshing;
}

interface Opts { method?: string; body?: unknown; raw?: { body: Blob; contentType: string }; query?: Record<string, string | number | boolean | undefined | null>; auth?: boolean; signal?: AbortSignal }

export async function api<T>(path: string, o: Opts = {}, retried = false): Promise<T> {
  const url = new URL(`${API_URL}/v1${path}`);
  for (const [k, v] of Object.entries(o.query ?? {})) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (o.raw) headers['Content-Type'] = o.raw.contentType; else if (o.body !== undefined) headers['Content-Type'] = 'application/json';
  if (o.auth !== false && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const sentWith = accessToken;
  let res: Response;
  try {
    res = await fetch(url.toString(), { method: o.method ?? 'GET', headers, body: o.raw ? o.raw.body : o.body !== undefined ? JSON.stringify(o.body) : undefined, signal: o.signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'network', 'Cannot reach CTF Radio servers. Check your connection.');
  }
  if (res.status === 401 && !retried && o.auth !== false && !path.startsWith('/auth/')) {
    // Another request may already have rotated the token while this one was in flight: just retry with it.
    if (accessToken !== sentWith || (await refreshSession())) return api<T>(path, o, true);
    await clearSession(); onSignedOut?.();
  }
  const text = await res.text();
  const json = text ? safeJson(text) : null;
  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'http_error', err?.message ?? `Request failed (${res.status})`, err?.details);
  }
  return json as T;
}
const safeJson = (t: string) => { try { return JSON.parse(t); } catch { return null; } };

export type AuthResult = { user: Me; session: Session };
export type RegisterResult = AuthResult | { verificationRequired: true; email: string };
export const needsVerification = (r: RegisterResult): r is { verificationRequired: true; email: string } => 'verificationRequired' in r;
export const authApi = {
  register: (b: { email: string; username: string; password: string }) => api<RegisterResult>('/auth/register', { method: 'POST', body: b, auth: false }),
  verifyEmail: (b: { email: string; code: string }) => api<AuthResult>('/auth/verify-email', { method: 'POST', body: b, auth: false }),
  resendVerification: (email: string) => api<{ ok: true }>('/auth/resend-verification', { method: 'POST', body: { email }, auth: false }),
  login: (b: { email: string; password: string }) => api<AuthResult>('/auth/login', { method: 'POST', body: b, auth: false }),
  google: (idToken: string) => api<AuthResult>('/auth/google', { method: 'POST', body: { idToken }, auth: false }),
  forgot: (email: string) => api<{ ok: boolean; message: string; emailEnabled: boolean }>('/auth/forgot-password', { method: 'POST', body: { email }, auth: false }),
  reset: (token: string, password: string) => api<{ ok: true }>('/auth/reset-password', { method: 'POST', body: { token, password }, auth: false }),
  logout: (refreshToken: string) => api('/auth/logout', { method: 'POST', body: { refreshToken }, auth: false }),
};
