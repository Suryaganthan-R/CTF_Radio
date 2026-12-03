import { api, ApiError, saveSession, clearSession, loadSession } from '@/lib/api';

const res = (status: number, body: unknown) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), json: async () => body }) as unknown as Response;
beforeEach(async () => { await clearSession(); });

describe('api client', () => {
  it('sends the bearer token and parses JSON', async () => {
    await saveSession({ accessToken: 'A1', refreshToken: 'R1', expiresIn: 900 });
    const f = jest.fn().mockResolvedValue(res(200, { ok: 1 })); global.fetch = f as never;
    expect(await api('/me')).toEqual({ ok: 1 });
    expect((f.mock.calls[0]![1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer A1' });
  });
  it('maps server errors to ApiError with code and message', async () => {
    global.fetch = jest.fn().mockResolvedValue(res(409, { error: { code: 'conflict', message: 'taken' } })) as never;
    await expect(api('/x', { auth: false })).rejects.toMatchObject({ status: 409, code: 'conflict', message: 'taken' });
  });
  it('reports network failure distinctly', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('failed')) as never;
    const e = (await api('/x').catch((x) => x)) as ApiError; expect(e).toBeInstanceOf(ApiError); expect(e.isNetwork).toBe(true);
  });
  it('refreshes once on 401, rotates stored tokens and retries; concurrent calls share one refresh', async () => {
    await saveSession({ accessToken: 'old', refreshToken: 'R1', expiresIn: 900 });
    let refreshCalls = 0;
    global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/auth/refresh')) { refreshCalls++; return res(200, { session: { accessToken: 'new', refreshToken: 'R2', expiresIn: 900 } }); }
      const auth = (init!.headers as Record<string, string>).Authorization;
      return auth === 'Bearer new' ? res(200, { v: 1 }) : res(401, { error: { code: 'unauthorized', message: 'expired' } });
    }) as never;
    const [a, b] = await Promise.all([api('/me'), api('/stats')]);
    expect(a).toEqual({ v: 1 }); expect(b).toEqual({ v: 1 }); expect(refreshCalls).toBe(1);
    expect((await loadSession()).refresh).toBe('R2');
  });
  it('signs out when refresh is rejected', async () => {
    await saveSession({ accessToken: 'old', refreshToken: 'R1', expiresIn: 900 });
    global.fetch = jest.fn(async (url: string) => (String(url).endsWith('/auth/refresh') ? res(401, {}) : res(401, { error: { code: 'unauthorized', message: 'expired' } }))) as never;
    await expect(api('/me')).rejects.toMatchObject({ status: 401 });
    expect((await loadSession()).access).toBeNull();
  });
});
