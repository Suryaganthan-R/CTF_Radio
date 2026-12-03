import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import { C, CATEGORY_META } from '@/theme/colors';
import type { Post, RecruitPost, Writeup } from '@/lib/types';
import { timeAgo } from '@/lib/time';
import { Avatar, Chip, Glass, Icon, NeonButton, Press, Tag, FadeUp } from './ui';
import { Sheet } from './Sheet';
import { api } from '@/lib/api';
import { toast } from '@/store/toast';
import { useLike } from '@/hooks/queries';
import { useMe } from '@/store/auth';
import { useQueryClient } from '@tanstack/react-query';
import * as H from '@/lib/haptics';

export const DIFF_COLOR = { beginner: C.green, intermediate: C.blue, advanced: C.amber, insane: C.red } as const;

export function LikeButton({ kind, id, liked, count }: { kind: 'post' | 'writeup'; id: string; liked: boolean; count: number }) {
  const like = useLike(kind); const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Press haptic={false} hitSlop={8} onPress={() => { s.value = withSequence(withSpring(1.5, { damping: 5 }), withSpring(1)); like.mutate({ id, on: !liked }); }} accessibilityLabel={liked ? 'Unlike' : 'Like'} accessibilityState={{ selected: liked }} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Animated.View style={a}><Icon name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? C.pink : C.mute} /></Animated.View>
      <Text style={{ color: liked ? C.pink : C.mute, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{count}</Text>
    </Press>
  );
}

const REASONS = [['spam', 'Spam'], ['abuse', 'Abuse or harassment'], ['copyright', 'Copyright'], ['illegal', 'Illegal content'], ['other', 'Something else']] as const;
export function MoreMenu({ targetType, targetId, ownerId, onDeleted, deletePath }: { targetType: 'post' | 'writeup' | 'recruitment' | 'comment' | 'team' | 'user'; targetId: string; ownerId?: string; onDeleted?: () => void; deletePath?: string }) {
  const me = useMe(); const [open, setOpen] = useState(false); const [reporting, setReporting] = useState(false); const [reason, setReason] = useState<string>('spam'); const [busy, setBusy] = useState(false);
  const qc = useQueryClient(); const canDelete = !!deletePath && !!me && (me.id === ownerId || me.role !== 'user');
  const send = async () => { setBusy(true); try { await api('/reports', { method: 'POST', body: { targetType, targetId, reason } }); H.success(); toast.success('Thanks, our moderators will review this.'); setOpen(false); setReporting(false); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  const del = async () => { setBusy(true); try { await api(deletePath!, { method: 'DELETE' }); await qc.invalidateQueries(); toast.success('Deleted'); setOpen(false); onDeleted?.(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return (
    <>
      <Press haptic={false} hitSlop={10} onPress={() => { setReporting(false); setOpen(true); }} accessibilityLabel="More options"><Icon name="ellipsis-horizontal" size={20} color={C.mute} /></Press>
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <View style={{ gap: 12 }}>
          {!reporting ? (<>
            {ownerId !== me?.id ? <NeonButton label="Report" icon="flag-outline" variant="ghost" onPress={() => setReporting(true)} /> : null}
            {canDelete ? <NeonButton label="Delete" icon="trash-outline" variant="danger" onPress={del} loading={busy} /> : null}
          </>) : (<>
            <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 22 }}>Report content</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{REASONS.map(([k, l]) => <Chip key={k} label={l} selected={reason === k} onPress={() => setReason(k)} color={C.red} />)}</View>
            <NeonButton label="Submit report" icon="send-outline" onPress={send} loading={busy} variant="danger" />
          </>)}
        </View>
      </Sheet>
    </>
  );
}

export function PostCard({ p, index = 0 }: { p: Post; index?: number }) {
  return (
    <FadeUp i={index}>
      <Press onPress={() => router.push({ pathname: '/community/post/[id]', params: { id: p.id } })} scale={0.985} accessibilityRole="link">
        <Glass style={{ padding: 14, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar name={p.author?.username ?? '?'} uri={p.author?.avatarUrl} size={34} />
            <View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>{p.author?.username ?? 'deleted user'}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>{timeAgo(p.createdAt)}</Text></View>
            <MoreMenu targetType="post" targetId={p.id} ownerId={p.author?.id} deletePath={`/community/posts/${p.id}`} />
          </View>
          <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 19, lineHeight: 22 }}>{p.title}</Text>
          <Text numberOfLines={3} style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20 }}>{p.body}</Text>
          {p.tags.length ? <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{p.tags.map((t) => <Tag key={t} label={`#${t}`} color={C.purple} />)}</View> : null}
          <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center', marginTop: 2 }}><LikeButton kind="post" id={p.id} liked={p.liked} count={p.likeCount} /><View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><Icon name="chatbubble-outline" size={18} color={C.mute} /><Text style={{ color: C.mute, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{p.commentCount}</Text></View></View>
        </Glass>
      </Press>
    </FadeUp>
  );
}

export function WriteupCard({ w, index = 0 }: { w: Writeup; index?: number }) {
  const cat = CATEGORY_META[w.category];
  return (
    <FadeUp i={index}>
      <Press onPress={() => router.push({ pathname: '/writeups/[id]', params: { id: w.id } })} scale={0.985} accessibilityRole="link">
        <Glass style={{ padding: 14, gap: 8, borderColor: `${cat.color}55` }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: `${cat.color}22` }}><Icon name={cat.icon as never} size={20} color={cat.color} /></View>
            <View style={{ flex: 1 }}><Text style={{ color: C.mute, fontFamily: 'Inter_600SemiBold', fontSize: 11, letterSpacing: 0.5 }}>WRITEUP · {w.ctfName.toUpperCase()}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>{w.author?.username ?? 'deleted'} · {timeAgo(w.createdAt)}</Text></View>
            <MoreMenu targetType="writeup" targetId={w.id} ownerId={w.author?.id} deletePath={`/writeups/${w.id}`} />
          </View>
          <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 19, lineHeight: 22 }}>{w.title}</Text>
          {w.excerpt ? <Text numberOfLines={2} style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19 }}>{w.excerpt}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}><Tag label={cat.label} color={cat.color} /><Tag label={w.difficulty} color={DIFF_COLOR[w.difficulty]} />{w.tags.slice(0, 2).map((t) => <Tag key={t} label={`#${t}`} color={C.mute} />)}<View style={{ flex: 1 }} /><LikeButton kind="writeup" id={w.id} liked={w.liked} count={w.likeCount} /></View>
        </Glass>
      </Press>
    </FadeUp>
  );
}

export function RecruitCard({ p, index = 0 }: { p: RecruitPost; index?: number }) {
  const hiring = p.kind === 'team_hiring';
  return (
    <FadeUp i={index}>
      <Press onPress={() => p.team && router.push({ pathname: '/teams/[id]', params: { id: p.team.id } })} scale={0.985} accessibilityRole="link" haptic={!!p.team}>
        <Glass style={{ padding: 14, gap: 8, borderColor: hiring ? 'rgba(198,255,61,0.5)' : 'rgba(56,189,248,0.5)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Tag label={hiring ? 'TEAM RECRUITING' : 'LOOKING FOR TEAM'} color={hiring ? C.lime : C.blue} icon={hiring ? 'megaphone-outline' : 'search-outline'} /><View style={{ flex: 1 }} />
            <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>{timeAgo(p.createdAt)}</Text><MoreMenu targetType="recruitment" targetId={p.id} ownerId={p.author?.id} />
          </View>
          <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 19 }}>{p.title}</Text>
          <Text numberOfLines={3} style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20 }}>{p.body}</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{p.skills.map((s) => <Tag key={s} label={CATEGORY_META[s].label} color={CATEGORY_META[s].color} />)}{p.availability ? <Tag label={p.availability} color={C.amber} icon="time-outline" /> : null}</View>
          <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{p.team ? `${p.team.name} · ${p.team.memberCount}/${p.team.maxMembers} members · ` : ''}by @{p.author?.username ?? 'deleted'}</Text>
        </Glass>
      </Press>
    </FadeUp>
  );
}
