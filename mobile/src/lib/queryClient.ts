import { QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError } from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 7 * 24 * 3600_000, // keep for a week so events remain readable offline
      retry: (n, e) => !(e instanceof ApiError && e.status < 500 && e.status !== 0) && n < 2,
      refetchOnReconnect: true,
      refetchOnWindowFocus: false,
      networkMode: 'offlineFirst',
    },
    mutations: { networkMode: 'online' },
  },
});
export const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'ctfradio.cache.v1', throttleTime: 2000 });
// Only read-only public/user data is persisted (never tokens, never admin data).
export const persistOptions = {
  persister, maxAge: 7 * 24 * 3600_000, buster: '1',
  dehydrateOptions: { shouldDehydrateQuery: (q: { queryKey: readonly unknown[]; state: { status: string } }) => q.state.status === 'success' && ['events', 'event', 'featured', 'recommended', 'calendar', 'saved', 'me', 'announcements'].includes(String(q.queryKey[0])) },
};
