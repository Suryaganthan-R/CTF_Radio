import React, { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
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
import { useMyTeams } from '@/hooks/queries';
import { Chip } from '@/components/ui';
import { toast } from '@/store/toast';
import * as H from '@/lib/haptics';

const schema = z.object({ title: z.string().trim().min(4, 'Title is too short').max(120), body: z.string().trim().min(10, 'Add a few details').max(2000), availability: z.string().trim().max(120).optional() });
type F = z.infer<typeof schema>;
export default function NewRecruitment() {
  const { teamId } = useLocalSearchParams<{ teamId?: string }>(); const mine = useMyTeams();
  const managed = (mine.data?.items ?? []).filter((t) => t.membership?.role === 'owner' || t.membership?.role === 'admin');
  const [team, setTeam] = useState<string | null>(teamId ?? null); const [skills, setSkills] = useState<CategoryKey[]>([]); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  const { control, handleSubmit } = useForm<F>({ resolver: zodResolver(schema), defaultValues: { title: '', body: '', availability: '' } });
  const submit = handleSubmit(async (v) => {
    setBusy(true);
    try { await api('/recruitment', { method: 'POST', body: { teamId: team, title: v.title, body: v.body, skills, availability: v.availability || null } }); await qc.invalidateQueries({ queryKey: ['recruitment'] }); H.success(); toast.success('Posted for 30 days'); router.back(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  });
  return (
    <Screen padTop={false} style={{ paddingTop: 12 }}>
      <Header title="Recruitment post" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5 }}>POSTING AS</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}><Chip label="Myself (looking for a team)" selected={!team} onPress={() => setTeam(null)} color={C.blue} />{managed.map((t) => <Chip key={t.id} label={`Team: ${t.name}`} selected={team === t.id} onPress={() => setTeam(t.id)} color={C.lime} />)}</ScrollView>
        <FormField control={control} name="title" label="Title" placeholder={team ? 'Need a pwn player for DEF CON quals' : 'Web & crypto player looking for a team'} />
        <FormField control={control} name="body" label="Details" multiline placeholder="Experience, goals, expectations, how to reach you…" maxLength={2000} />
        <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5 }}>{team ? 'SKILLS NEEDED' : 'MY SKILLS'}</Text>
        <CategoryPicker value={skills} onChange={setSkills} />
        <FormField control={control} name="availability" label="Availability" icon="time-outline" placeholder="Weekends, UTC+5:30" />
        <NeonButton label="Publish" icon="megaphone-outline" variant="lime" onPress={submit} loading={busy} />
      </ScrollView>
    </Screen>
  );
}
