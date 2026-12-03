import React, { useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { C, CATEGORY_META, type CategoryKey } from '@/theme/colors';
import { Avatar, ErrorState, Glass, NeonButton, Screen, SectionHeader, Skeleton, Tag } from '@/components/ui';
import { Header } from '@/components/Header';
import { FormField } from '@/components/Form';
import { CategoryPicker } from '@/components/CategoryPicker';
import { PhotoPicker } from '@/components/Photo';
import { useTeam, useTeamMembers } from '@/hooks/queries';
import { pickSquareJpeg, uploadImage } from '@/lib/upload';
import { useMe } from '@/store/auth';
import { toast } from '@/store/toast';
import type { Team } from '@/lib/types';
import * as H from '@/lib/haptics';

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(32).regex(/^[\w .\-]+$/, 'Letters, numbers, spaces, . _ - only'),
  description: z.string().trim().max(500).optional(), availability: z.string().trim().max(120).optional(), organization: z.string().trim().max(80).optional(), contact: z.string().trim().max(200).optional(),
  maxMembers: z.string().regex(/^\d{1,2}$/, 'Number 1–50').refine((v) => +v >= 1 && +v <= 50, 'Number 1–50'),
});
type F = z.infer<typeof schema>;

export default function EditTeam() {
  const { id } = useLocalSearchParams<{ id: string }>(); const q = useTeam(id);
  const t = q.data?.team; const manager = t?.membership?.status === 'active' && (t.membership.role === 'owner' || t.membership.role === 'admin');
  return (
    <Screen padTop={false} style={{ paddingTop: 12 }}>
      <Header title="Edit team" />
      {q.isLoading ? <View style={{ padding: 16, gap: 12 }}><Skeleton h={120} r={20} /><Skeleton h={300} r={20} /></View>
        : q.error || !t ? <ErrorState error={q.error ?? new Error('Team not found')} onRetry={() => void q.refetch()} />
        : !manager ? <ErrorState error={new Error('Only the captain and admins can edit this team')} /> : <Editor team={t} />}
    </Screen>
  );
}

function Editor({ team }: { team: Team }) {
  const qc = useQueryClient(); const me = useMe(); const members = useTeamMembers(team.id);
  const isCaptain = team.membership?.role === 'owner';
  const { control, handleSubmit } = useForm<F>({ resolver: zodResolver(schema), defaultValues: { name: team.name, description: team.description, availability: team.availability ?? '', organization: team.organization ?? '', contact: team.contact ?? '', maxMembers: String(team.maxMembers) } });
  const [cats, setCats] = useState<CategoryKey[]>(team.categories); const [recruiting, setRecruiting] = useState(team.recruiting);
  const [busy, setBusy] = useState(false); const [photoBusy, setPhotoBusy] = useState(false); const [logo, setLogo] = useState<string | null>(team.logoUrl); const [xfer, setXfer] = useState<string | null>(null);

  const changeLogo = async () => {
    try {
      const uri = await pickSquareJpeg(); if (!uri) return;
      setPhotoBusy(true);
      const r = await uploadImage<{ team: Team }>(`/teams/${team.id}/logo`, uri); setLogo(r.team.logoUrl); await qc.invalidateQueries(); H.success(); toast.success('Team logo updated');
    } catch (e) { toast.error((e as Error).message); } finally { setPhotoBusy(false); }
  };
  const removeLogo = async () => {
    setPhotoBusy(true);
    try { await api(`/teams/${team.id}/logo`, { method: 'DELETE' }); setLogo(null); await qc.invalidateQueries(); toast.success('Logo removed'); } catch (e) { toast.error((e as Error).message); } finally { setPhotoBusy(false); }
  };
  const save = handleSubmit(async (v) => {
    setBusy(true);
    try {
      await api(`/teams/${team.id}`, { method: 'PATCH', body: { name: v.name, description: v.description ?? '', categories: cats, availability: v.availability || null, organization: v.organization || null, contact: v.contact || null, maxMembers: Number(v.maxMembers), recruiting } });
      await qc.invalidateQueries(); H.success(); toast.success('Team updated'); router.back();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  });
  const makeCaptain = (userId: string, username: string) => Alert.alert('Make ' + username + ' the captain?', 'They become the team owner and can edit or delete the team. You stay on as an admin.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Make captain', style: 'destructive', onPress: async () => {
      setXfer(userId);
      try { await api(`/teams/${team.id}/transfer`, { method: 'POST', body: { userId } }); await qc.invalidateQueries(); H.success(); toast.success(`${username} is now the captain`); router.back(); }
      catch (e) { toast.error((e as Error).message); } finally { setXfer(null); }
    } },
  ]);
  const candidates = (members.data?.items ?? []).filter((m) => m.status === 'active' && m.userId !== me?.id);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 80 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <PhotoPicker kind="logo" name={team.name} uri={logo} busy={photoBusy} onPick={() => void changeLogo()} onRemove={() => void removeLogo()} />
      <FormField control={control} name="name" label="Team name" />
      <FormField control={control} name="description" label="About the team" multiline maxLength={500} placeholder="What does your team focus on?" />
      <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5 }}>SKILLS YOU PLAY</Text>
      <CategoryPicker value={cats} onChange={setCats} />
      <FormField control={control} name="availability" label="Availability" icon="time-outline" placeholder="Weekends, IST evenings…" />
      <FormField control={control} name="organization" label="College / organization (optional)" icon="school-outline" />
      <FormField control={control} name="contact" label="Contact (shown to members only)" icon="chatbubble-outline" autoCapitalize="none" />
      <FormField control={control} name="maxMembers" label="Max members" keyboardType="number-pad" />
      <Glass style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>Open for recruiting</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Players can request to join while there is space.</Text></View><Switch value={recruiting} onValueChange={setRecruiting} trackColor={{ true: C.violet, false: C.line }} thumbColor={recruiting ? C.green : C.mute} /></Glass>
      <NeonButton label="Save changes" icon="checkmark" variant="lime" onPress={save} loading={busy} />

      {isCaptain ? (
        <View style={{ marginTop: 10 }}>
          <SectionHeader title="Choose captain" icon="ribbon" accent={C.amber} />
          <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12, marginBottom: 10 }}>The captain owns the team: they can edit it, manage members and delete it. Pick a current member to hand the role to.</Text>
          {members.isLoading ? <Skeleton h={56} r={16} /> : candidates.length === 0 ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular' }}>Add members first. You are the only active member.</Text> : candidates.map((m) => (
            <Glass key={m.userId} style={{ padding: 12, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={m.username} uri={m.avatarUrl} size={38} />
              <View style={{ flex: 1, gap: 3 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{m.username}</Text>{m.role === 'admin' ? <Tag label="admin" color={C.purple} /> : null}{m.categories.length ? <View style={{ flexDirection: 'row', gap: 4 }}>{m.categories.slice(0, 3).map((c) => <Tag key={c} label={CATEGORY_META[c].label} color={CATEGORY_META[c].color} />)}</View> : null}</View>
              <NeonButton small variant="ghost" label="Make captain" icon="ribbon-outline" loading={xfer === m.userId} onPress={() => makeCaptain(m.userId, m.username)} />
            </Glass>))}
        </View>
      ) : null}
    </ScrollView>
  );
}
