import React, { useState } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { C } from '@/theme/colors';
import { EmptyState, ErrorState, EventSkeletonList, Screen } from '@/components/ui';
import { Header } from '@/components/Header';
import { EventCard } from '@/components/EventCard';
import { useSaved } from '@/hooks/queries';
import { useNow } from '@/hooks/useNow';

export default function Saved() {
  const q = useSaved(); const now = useNow(30_000); const [r, setR] = useState(false);
  return (
    <Screen>
      <Header title="Saved CTFs" subtitle={q.data ? `${q.data.items.length} saved` : undefined} />
      {q.isLoading ? <EventSkeletonList n={4} /> : q.error && !q.data ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
        <FlatList data={q.data?.items ?? []} keyExtractor={(e) => e.id} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 60 }} renderItem={({ item, index }) => <EventCard e={item} now={now} index={index} />}
          refreshControl={<RefreshControl refreshing={r} onRefresh={async () => { setR(true); await q.refetch(); setR(false); }} tintColor={C.purple} />}
          ListEmptyComponent={<EmptyState icon="star-outline" title="No saved events yet" body="Tap ★ on any event or swipe its card right to keep it here." action={{ label: 'Explore events', onPress: () => router.replace('/(tabs)/explore') }} />} />
      )}
    </Screen>
  );
}
