import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Chip, NeonButton, Screen } from '@/components/ui';
import { Header } from '@/components/Header';
import { FormField } from '@/components/Form';
import { toast } from '@/store/toast';
import * as H from '@/lib/haptics';

const schema = z.object({ title: z.string().trim().min(3, 'Title is too short').max(140), body: z.string().trim().min(3, 'Write something').max(5000), tags: z.string().trim().optional() });
type F = z.infer<typeof schema>;
export default function NewPost() {
  const { control, handleSubmit } = useForm<F>({ resolver: zodResolver(schema), defaultValues: { title: '', body: '', tags: '' } });
  const [kind, setKind] = useState<'discussion' | 'question'>('discussion'); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  const submit = handleSubmit(async (v) => {
    setBusy(true);
    try {
      const tags = (v.tags ?? '').split(/[,\s]+/).map((t) => t.replace(/^#/, '').toLowerCase()).filter(Boolean).slice(0, 6);
      await api('/community/posts', { method: 'POST', body: { title: v.title, body: v.body, kind, tags } });
      await qc.invalidateQueries({ queryKey: ['posts'] }); H.success(); toast.success('Posted'); router.back();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  });
  return (
    <Screen padTop={false} style={{ paddingTop: 12 }}>
      <Header title="New post" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 8 }}><Chip label="Discussion" selected={kind === 'discussion'} onPress={() => setKind('discussion')} /><Chip label="Question" selected={kind === 'question'} onPress={() => setKind('question')} color="#38BDF8" /></View>
        <FormField control={control} name="title" label="Title" placeholder="What's on your mind?" maxLength={140} />
        <FormField control={control} name="body" label="Body" placeholder="Share details, links, context…" multiline maxLength={5000} style={{ minHeight: 180 }} />
        <FormField control={control} name="tags" label="Tags (optional)" placeholder="web, htb, beginner" autoCapitalize="none" />
        <NeonButton label="Publish" icon="paper-plane-outline" variant="lime" onPress={submit} loading={busy} />
      </ScrollView>
    </Screen>
  );
}
