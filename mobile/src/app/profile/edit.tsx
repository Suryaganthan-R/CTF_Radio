import React, { useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth, useMe } from '@/store/auth';
import { C, type CategoryKey } from '@/theme/colors';
import { Glass, NeonButton, Screen } from '@/components/ui';
import { Header } from '@/components/Header';
import { FormField } from '@/components/Form';
import { CategoryPicker } from '@/components/CategoryPicker';
import type { Me } from '@/lib/types';
import { toast } from '@/store/toast';
import { PhotoPicker } from '@/components/Photo';
import { pickSquareJpeg, uploadImage } from '@/lib/upload';
import * as H from '@/lib/haptics';

const schema = z.object({
  username: z.string().trim().regex(/^[A-Za-z0-9_]{3,24}$/, '3–24 letters, numbers or underscores'),
  bio: z.string().trim().max(280, 'Max 280 characters').optional(), organization: z.string().trim().max(80).optional(),
  country: z.string().trim().refine((v) => !v || /^[A-Za-z]{2}$/.test(v), 'Two-letter country code, e.g. IN').optional(),
  interests: z.string().trim().optional(),
});
type F = z.infer<typeof schema>;
export default function EditProfile() {
  const me = useMe()!; const setUser = useAuth((s) => s.setUser); const qc = useQueryClient();
  const { control, handleSubmit } = useForm<F>({ resolver: zodResolver(schema), defaultValues: { username: me.username, bio: me.bio, organization: me.organization ?? '', country: me.country ?? '', interests: me.interests.join(', ') } });
  const [cats, setCats] = useState<CategoryKey[]>(me.categories); const [pub, setPub] = useState(me.publicProfile); const [busy, setBusy] = useState(false); const [photoBusy, setPhotoBusy] = useState(false);
  const changePhoto = async () => {
    try {
      const uri = await pickSquareJpeg(); if (!uri) return;
      setPhotoBusy(true);
      const r = await uploadImage<{ user: Me }>('/me/avatar', uri); setUser(r.user); void qc.invalidateQueries(); H.success(); toast.success('Profile photo updated');
    } catch (e) { toast.error((e as Error).message); } finally { setPhotoBusy(false); }
  };
  const removePhoto = async () => {
    setPhotoBusy(true);
    try { const r = await api<{ user: Me }>('/me/avatar', { method: 'DELETE' }); setUser(r.user); void qc.invalidateQueries(); toast.success('Photo removed'); } catch (e) { toast.error((e as Error).message); } finally { setPhotoBusy(false); }
  };
  const submit = handleSubmit(async (v) => {
    setBusy(true);
    try {
      const r = await api<{ user: Me }>('/me', { method: 'PATCH', body: { username: v.username, bio: v.bio ?? '', organization: v.organization || null, country: v.country ? v.country.toUpperCase() : null, interests: (v.interests ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12), categories: cats, publicProfile: pub } });
      setUser(r.user); await qc.invalidateQueries(); H.success(); toast.success('Profile updated'); router.back();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  });
  return (
    <Screen padTop={false} style={{ paddingTop: 12 }}>
      <Header title="Edit profile" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <PhotoPicker kind="avatar" name={me.username} uri={me.avatarUrl} busy={photoBusy} onPick={() => void changePhoto()} onRemove={() => void removePhoto()} />
        <FormField control={control} name="username" label="Username" icon="at-outline" autoCapitalize="none" />
        <FormField control={control} name="bio" label="Bio" multiline maxLength={280} placeholder="CTF player • Web | Crypto • Student" />
        <FormField control={control} name="organization" label="College / organization (optional)" icon="school-outline" />
        <FormField control={control} name="country" label="Country code (optional)" icon="flag-outline" autoCapitalize="characters" maxLength={2} placeholder="IN" />
        <FormField control={control} name="interests" label="Cybersecurity interests (comma separated)" icon="bulb-outline" placeholder="bug bounty, malware analysis" />
        <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5 }}>PREFERRED CTF CATEGORIES</Text>
        <CategoryPicker value={cats} onChange={setCats} />
        <Glass style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>Public profile</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Anyone signed in can view your profile page and shared link.</Text></View><Switch value={pub} onValueChange={setPub} trackColor={{ true: C.violet, false: C.line }} thumbColor={pub ? C.green : C.mute} /></Glass>
        <NeonButton label="Save changes" icon="checkmark" variant="lime" onPress={submit} loading={busy} />
      </ScrollView>
    </Screen>
  );
}
