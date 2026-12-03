import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { CATEGORY_KEYS, CATEGORY_META, C } from '@/theme/colors';
import { Chip, Glass, NeonButton, Screen } from '@/components/ui';
import { Header } from '@/components/Header';
import { FormField } from '@/components/Form';
import { Markdown } from '@/components/Markdown';
import { toast } from '@/store/toast';
import * as H from '@/lib/haptics';

const schema = z.object({
  title: z.string().trim().min(4, 'Title is too short').max(140), ctfName: z.string().trim().min(2, 'Which CTF was this?').max(120), challenge: z.string().trim().max(120).optional(),
  body: z.string().trim().min(20, 'Write at least a few sentences').max(40000), externalUrl: z.string().trim().url('Enter a valid https:// link').refine((u) => /^https?:\/\//.test(u), 'http(s) only').optional().or(z.literal('')), tags: z.string().trim().optional(),
});
type F = z.infer<typeof schema>;
const DIFFS = ['beginner', 'intermediate', 'advanced', 'insane'] as const;
const TEMPLATE = '## Challenge\nWhat was the task?\n\n## Approach\nHow did you think about it?\n\n```python\n# your solve script\n```\n\n## Takeaways\nWhat did you learn?';

export default function NewWriteup() {
  const { control, handleSubmit } = useForm<F>({ resolver: zodResolver(schema), defaultValues: { title: '', ctfName: '', challenge: '', body: TEMPLATE, externalUrl: '', tags: '' } });
  const body = useWatch({ control, name: 'body' });
  const [cat, setCat] = useState<keyof typeof CATEGORY_META>('web'); const [diff, setDiff] = useState<(typeof DIFFS)[number]>('beginner'); const [preview, setPreview] = useState(false); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  const submit = handleSubmit(async (v) => {
    setBusy(true);
    try {
      const tags = (v.tags ?? '').split(/[,\s]+/).map((t) => t.replace(/^#/, '').toLowerCase()).filter(Boolean).slice(0, 8);
      const r = await api<{ writeup: { id: string } }>('/writeups', { method: 'POST', body: { title: v.title, ctfName: v.ctfName, challenge: v.challenge || null, category: cat, difficulty: diff, body: v.body, externalUrl: v.externalUrl || null, tags } });
      await qc.invalidateQueries({ queryKey: ['writeups'] }); await qc.invalidateQueries({ queryKey: ['stats'] }); H.success(); toast.success('Writeup published');
      router.replace({ pathname: '/writeups/[id]', params: { id: r.writeup.id } });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  });
  return (
    <Screen padTop={false} style={{ paddingTop: 12 }}>
      <Header title="Submit writeup" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <FormField control={control} name="title" label="Title" placeholder="e.g. Heap grooming in picoCTF 'Cache Me'" />
        <FormField control={control} name="ctfName" label="CTF" placeholder="picoCTF 2026" />
        <FormField control={control} name="challenge" label="Challenge (optional)" placeholder="Challenge name" />
        <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5 }}>CATEGORY</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{CATEGORY_KEYS.map((k) => <Chip key={k} label={CATEGORY_META[k].label} selected={cat === k} onPress={() => setCat(k)} color={CATEGORY_META[k].color} />)}</View>
        <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5 }}>DIFFICULTY</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{DIFFS.map((d) => <Chip key={d} label={d[0]!.toUpperCase() + d.slice(1)} selected={diff === d} onPress={() => setDiff(d)} color={C.amber} />)}</View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Chip label="Write" selected={!preview} onPress={() => setPreview(false)} color={C.blue} /><Chip label="Preview" icon="eye-outline" selected={preview} onPress={() => setPreview(true)} color={C.blue} /></View>
        {preview ? <Glass style={{ padding: 14, minHeight: 200 }}><Markdown>{body}</Markdown></Glass> : <FormField control={control} name="body" label="Writeup (Markdown)" multiline style={{ minHeight: 280, fontFamily: 'JetBrainsMono_500Medium', fontSize: 13 }} autoCapitalize="none" />}
        <FormField control={control} name="externalUrl" label="External reference (optional)" icon="link-outline" placeholder="https://your-blog.com/post" autoCapitalize="none" keyboardType="url" />
        <FormField control={control} name="tags" label="Tags (optional)" placeholder="heap, tcache, glibc" autoCapitalize="none" />
        <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Only submit your own work. Do not paste content from other authors or sites without permission.</Text>
        <NeonButton label="Publish writeup" icon="cloud-upload-outline" variant="lime" onPress={submit} loading={busy} />
      </ScrollView>
    </Screen>
  );
}
