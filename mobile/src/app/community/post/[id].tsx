import React from 'react';
import { ScrollView, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C } from '@/theme/colors';
import { Avatar, ErrorState, Glass, Screen, Skeleton, Tag } from '@/components/ui';
import { Header } from '@/components/Header';
import { Comments } from '@/components/Comments';
import { LikeButton, MoreMenu } from '@/components/Social';
import { usePost } from '@/hooks/queries';
import { timeAgo } from '@/lib/time';

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>(); const q = usePost(id); const p = q.data?.post;
  return (
    <Screen>
      <Header title="Discussion" right={p ? [{ icon: 'share-outline', label: 'Share', onPress: () => void Share.share({ message: `${p.title}\n\n${p.body.slice(0, 200)}` }) }] : undefined} />
      {q.isLoading ? <View style={{ padding: 16 }}><Skeleton h={200} r={20} /></View> : q.error || !p ? <ErrorState error={q.error ?? new Error('Post not found')} onRetry={() => void q.refetch()} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
          <Glass style={{ padding: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Avatar name={p.author?.username ?? '?'} uri={p.author?.avatarUrl} size={40} /><View style={{ flex: 1 }}><Text onPress={() => p.author && router.push({ pathname: '/profile/[username]', params: { username: p.author.username } })} style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{p.author?.username ?? 'deleted user'}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{timeAgo(p.createdAt)} · {p.kind}</Text></View><MoreMenu targetType="post" targetId={p.id} ownerId={p.author?.id} deletePath={`/community/posts/${p.id}`} onDeleted={() => router.back()} /></View>
            <Text selectable style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 26, lineHeight: 28 }}>{p.title}</Text>
            <Text selectable style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 23 }}>{p.body}</Text>
            {p.tags.length ? <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{p.tags.map((t) => <Tag key={t} label={`#${t}`} color={C.purple} />)}</View> : null}
            <LikeButton kind="post" id={p.id} liked={p.liked} count={p.likeCount} />
          </Glass>
          <Comments base="/community/posts" id={p.id} />
        </ScrollView>
      )}
    </Screen>
  );
}
