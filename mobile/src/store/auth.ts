import { create } from 'zustand';
import { api, authApi, clearSession, getRefreshToken, loadSession, saveSession, setSignedOutHandler, type AuthResult } from '@/lib/api';
import type { Me } from '@/lib/types';
import { queryClient } from '@/lib/queryClient';

interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn';
  user: Me | null;
  hydrate: () => Promise<void>;
  accept: (r: AuthResult) => Promise<void>;
  setUser: (u: Me) => void;
  signOut: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  status: 'loading',
  user: null,
  hydrate: async () => {
    const { access, refresh } = await loadSession();
    if (!access && !refresh) return set({ status: 'signedOut' });
    try {
      const r = await api<{ user: Me }>('/me');
      set({ user: r.user, status: 'signedIn' });
    } catch (e) {
      // Offline at launch with a stored session: stay signed in (cached data remains usable) instead of logging the user out.
      if ((e as { code?: string }).code === 'network') {
        const cached = queryClient.getQueryData<{ user: Me }>(['me']);
        set({ user: cached?.user ?? null, status: 'signedIn' });
      } else { await clearSession(); set({ status: 'signedOut', user: null }); }
    }
  },
  accept: async (r) => { await saveSession(r.session); queryClient.clear(); set({ user: r.user, status: 'signedIn' }); },
  setUser: (user) => set({ user }),
  signOut: async () => {
    const rt = await getRefreshToken();
    if (rt) await authApi.logout(rt).catch(() => undefined); // best effort; the token is revoked server-side when reachable
    await clearSession(); queryClient.clear(); set({ user: null, status: 'signedOut' });
  },
}));
setSignedOutHandler(() => { queryClient.clear(); useAuth.setState({ user: null, status: 'signedOut' }); });
export const useMe = () => useAuth((s) => s.user);
