import React from 'react';
import { FlatList, Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { C } from '@/theme/colors';
import { EmptyState, ErrorState, FadeUp, Glass, Icon, Press, Screen, Skeleton, type IconName } from '@/components/ui';
import { Header } from '@/components/Header';
import { flat, useNotifications } from '@/hooks/queries';
import { routeFromNotification } from '@/lib/push';
import { timeAgo } from '@/lib/time';
import type { AppNotification } from '@/lib/types';

const ICON: Record<string, [IconName, string]> = { reminders: ['alarm', C.pink], startingSoon: ['flash', C.amber], savedEventUpdates: ['refresh-circle', C.blue], teamInvites: ['people', C.purple], recruitment: ['megaphone', C.lime], community: ['chatbubble-ellipses', C.green], announcements: ['radio', C.blue] };

export default function Notifications() {
  const q = useNotifications(); const qc = useQueryClient();
  const items = flat<AppNotification>(q.data);
  const read = useMutation({ mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST' }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['notifications'] }); void qc.invalidateQueries({ queryKey: ['unread'] }); } });
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['notifications'] }); void qc.invalidateQueries({ queryKey: ['unread'] }); } });
  return (
    <Screen>
      <Header title="Notifications" right={items.some((n) => !n.readAt) ? [{ icon: 'checkmark-done', label: 'Mark all read', onPress: () => readAll.mutate() }] : undefined} />
      {q.isLoading ? <View style={{ padding: 16, gap: 10 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={72} r={18} />)}</View> : q.error && !items.length ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
        <FlatList data={items} keyExtractor={(n) => n.id} contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }} onEndReached={() => { if (q.hasNextPage) void q.fetchNextPage(); }}
          renderItem={({ item, index }) => { const [icon, color] = ICON[item.type] ?? ['notifications', C.purple]; return (
            <FadeUp i={index}><Press onPress={() => { if (!item.readAt) read.mutate(item.id); routeFromNotification({ ...item.data, ...(item.type === 'community' ? {} : {}) }); }}>
              <Glass style={{ padding: 14, flexDirection: 'row', gap: 12, borderColor: item.readAt ? 'rgba(168,85,247,0.15)' : color }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: `${color}22` }}><Icon name={icon} size={20} color={color} /></View>
                <View style={{ flex: 1, gap: 2 }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 17 }}>{item.title}</Text><Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{item.body}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11, marginTop: 2 }}>{timeAgo(item.createdAt)}</Text></View>
                {!item.readAt ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color, marginTop: 6 }} /> : null}
              </Glass></Press></FadeUp>); }}
          ListEmptyComponent={<EmptyState icon="notifications-off-outline" title="You're all caught up" body="Reminders, team invites and community activity will show up here." />} />
      )}
    </Screen>
  );
}
