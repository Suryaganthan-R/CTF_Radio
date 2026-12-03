import React from 'react';
import { Linking, ScrollView, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { C, CATEGORY_META } from '@/theme/colors';
import { Avatar, ErrorState, Glass, Icon, NeonButton, Press, Screen, SectionHeader, Skeleton, Tag } from '@/components/ui';
import { Header } from '@/components/Header';
import { Markdown } from '@/components/Markdown';
import { Comments } from '@/components/Comments';
import { DIFF_COLOR, LikeButton, MoreMenu } from '@/components/Social';
import { useWriteup } from '@/hooks/queries';
import { timeAgo } from '@/lib/time';
import { toast } from '@/store/toast';

export default function WriteupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>(); const q = useWriteup(id); const w = q.data?.writeup; const qc = useQueryClient();
  const mark = useMutation({
    mutationFn: (on: boolean) => api(`/writeups/${id}/bookmark`, { method: on ? 'PUT' : 'DELETE' }),
    onSuccess: (_r, on) => { toast.success(on ? 'Saved to your learning list' : 'Removed'); void qc.invalidateQueries({ queryKey: ['writeup', id] }); void qc.invalidateQueries({ queryKey: ['savedWriteups'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const cat = w ? CATEGORY_META[w.category] : null;
  return (
    <Screen>
      <Header title="Writeup" right={w ? [{ icon: w.bookmarked ? 'bookmark' : 'bookmark-outline', label: 'Save writeup', color: w.bookmarked ? C.lime : C.soft, onPress: () => mark.mutate(!w.bookmarked) }, { icon: 'share-outline', label: 'Share', onPress: () => void Share.share({ message: `${w.title} (${w.ctfName})` }) }] : undefined} />
      {q.isLoading ? <View style={{ padding: 16, gap: 12 }}><Skeleton h={120} r={20} /><Skeleton h={300} r={20} /></View> : q.error || !w || !cat ? <ErrorState error={q.error ?? new Error('Writeup not found')} onRetry={() => void q.refetch()} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
          <Glass style={{ padding: 16, gap: 10, borderColor: `${cat.color}66` }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}><Tag label={cat.full} color={cat.color} /><Tag label={w.difficulty} color={DIFF_COLOR[w.difficulty]} /><Tag label={w.ctfName} color={C.purple} icon="flag-outline" />{w.challenge ? <Tag label={w.challenge} color={C.mute} /> : null}</View>
            <Text selectable style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 28, lineHeight: 30 }}>{w.title}</Text>
            <Press onPress={() => w.author && router.push({ pathname: '/profile/[username]', params: { username: w.author.username } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Avatar name={w.author?.username ?? '?'} uri={w.author?.avatarUrl} size={34} /><View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>{w.author?.username ?? 'deleted user'}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{timeAgo(w.createdAt)} · community-submitted</Text></View><MoreMenu targetType="writeup" targetId={w.id} ownerId={w.author?.id} deletePath={`/writeups/${w.id}`} onDeleted={() => router.back()} /></Press>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{w.tags.map((t) => <Tag key={t} label={`#${t}`} color={C.mute} />)}</View>
            <LikeButton kind="writeup" id={w.id} liked={w.liked} count={w.likeCount} />
          </Glass>
          {w.externalUrl ? <NeonButton label="Open author's reference ↗" icon="link-outline" variant="ghost" onPress={() => void Linking.openURL(w.externalUrl!)} /> : null}
          <Glass style={{ padding: 16 }}><Markdown>{w.body ?? ''}</Markdown></Glass>
          {q.data?.related.length ? <View><SectionHeader title="Related learning" icon="school" accent={C.green} />{q.data.related.map((r) => <Press key={r.id} onPress={() => router.push({ pathname: '/writeups/[id]', params: { id: r.id } })} style={{ marginBottom: 8 }}><Glass style={{ padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="document-text-outline" size={20} color={CATEGORY_META[r.category].color} /><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 16 }}>{r.title}</Text><Text style={{ color: C.mute, fontSize: 12, fontFamily: 'Inter_400Regular' }}>{r.ctfName} · {r.difficulty}</Text></View></Glass></Press>)}</View> : null}
          <Comments base="/writeups" id={w.id} />
        </ScrollView>
      )}
    </Screen>
  );
}
