import React, { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { C, type CategoryKey } from '@/theme/colors';
import { NeonButton, Screen } from '@/components/ui';
import { Header } from '@/components/Header';
import { FormField } from '@/components/Form';
import { CategoryPicker } from '@/components/CategoryPicker';
import { toast } from '@/store/toast';
import * as H from '@/lib/haptics';

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(32).regex(/^[\w .\-]+$/, 'Letters, numbers, spaces, . _ - only'),
  description: z.string().trim().max(500).optional(), availability: z.string().trim().max(120).optional(), organization: z.string().trim().max(80).optional(), contact: z.string().trim().max(200).optional(),
  maxMembers: z.string().regex(/^\d{1,2}$/, 'Number 1–50').refine((v) => +v >= 1 && +v <= 50, 'Number 1–50'),
});
type F = z.infer<typeof schema>;
export default function NewTeam() {
  const { control, handleSubmit } = useForm<F>({ resolver: zodResolver(schema), defaultValues: { name: '', description: '', availability: '', organization: '', contact: '', maxMembers: '10' } });
  const [cats, setCats] = useState<CategoryKey[]>([]); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  const submit = handleSubmit(async (v) => {
    setBusy(true);
    try {
      const r = await api<{ team: { id: string } }>('/teams', { method: 'POST', body: { name: v.name, description: v.description ?? '', categories: cats, availability: v.availability || null, organization: v.organization || null, contact: v.contact || null, maxMembers: Number(v.maxMembers) } });
      await qc.invalidateQueries(); H.success(); toast.success('Team created'); router.replace({ pathname: '/teams/[id]', params: { id: r.team.id } });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  });
  return (
    <Screen padTop={false} style={{ paddingTop: 12 }}>
      <Header title="Create team" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <FormField control={control} name="name" label="Team name" placeholder="NullByte" />
        <FormField control={control} name="description" label="About the team" multiline placeholder="What does your team focus on?" maxLength={500} />
        <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5 }}>SKILLS YOU PLAY</Text>
        <CategoryPicker value={cats} onChange={setCats} />
        <FormField control={control} name="availability" label="Availability" icon="time-outline" placeholder="Weekends, IST evenings…" />
        <FormField control={control} name="organization" label="College / organization (optional)" icon="school-outline" placeholder="MIT, NIT Trichy…" />
        <FormField control={control} name="contact" label="Contact (shown to members only)" icon="chatbubble-outline" placeholder="Discord invite or email" autoCapitalize="none" />
        <FormField control={control} name="maxMembers" label="Max members" keyboardType="number-pad" />
        <NeonButton label="Create team" icon="shield-checkmark-outline" variant="lime" onPress={submit} loading={busy} />
      </ScrollView>
    </Screen>
  );
}
