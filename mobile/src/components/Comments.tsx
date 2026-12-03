import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { C } from '@/theme/colors';
import { Avatar, EmptyState, Field, Glass, NeonButton, Press, Skeleton, Icon } from './ui';
import { MoreMenu } from './Social';
import { flat, useComments } from '@/hooks/queries';
import { timeAgo } from '@/lib/time';
import { toast } from '@/store/toast';
import { useMe } from '@/store/auth';
import type { Comment } from '@/lib/types';
import * as H from '@/lib/haptics';

export function Comments({ base, id }: { base: '/community/posts' | '/writeups'; id: string }) {
  const q = useComments(base, id); const qc = useQueryClient(); const me = useMe(); const [text, setText] = useState('');
  const items = flat<Comment>(q.data);
  const add = useMutation({
    mutationFn: () => api(`${base}/${id}/comments`, { method: 'POST', body: { body: text.trim() } }),
    onSuccess: () => { setText(''); H.success(); void qc.invalidateQueries({ queryKey: ['comments', base, id] }); void qc.invalidateQueries({ queryKey: [base === '/writeups' ? 'writeup' : 'post', id] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 20 }}>Comments</Text>
      <Field value={text} onChangeText={setText} placeholder="Add a comment…" multiline maxLength={1500} />
      <NeonButton label="Post comment" icon="send-outline" small disabled={!text.trim()} loading={add.isPending} onPress={() => add.mutate()} />
      {q.isLoading ? <Skeleton h={60} r={16} /> : items.length ? items.map((c) => (
        <Glass key={c.id} style={{ padding: 12, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Avatar name={c.author?.username ?? '?'} uri={c.author?.avatarUrl} size={26} /><Text style={{ flex: 1, color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{c.author?.username ?? 'deleted user'} <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular' }}>· {timeAgo(c.createdAt)}</Text></Text>
            <MoreMenu targetType="comment" targetId={c.id} ownerId={c.author?.id} deletePath={`/community/comments/${c.id}`} /></View>
          <Text selectable style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20 }}>{c.body}</Text>
        </Glass>)) : <EmptyState icon="chatbubble-outline" title="No comments yet" body={me ? 'Start the conversation.' : undefined} />}
      {q.hasNextPage ? <Press onPress={() => void q.fetchNextPage()} style={{ alignItems: 'center', padding: 8 }}><Text style={{ color: C.purple, fontFamily: 'Inter_600SemiBold' }}>Load more</Text></Press> : null}
      <Icon name="ellipsis-horizontal" size={1} color="transparent" />
    </View>
  );
}
