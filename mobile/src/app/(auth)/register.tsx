import React, { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthShell } from '@/components/AuthShell';
import { FormField } from '@/components/Form';
import { NeonButton, Press, FadeUp } from '@/components/ui';
import { authApi, needsVerification } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { toast } from '@/store/toast';
import { C } from '@/theme/colors';
import { track } from '@/lib/monitoring';
import * as H from '@/lib/haptics';

const schema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  username: z.string().trim().regex(/^[A-Za-z0-9_]{3,24}$/, '3–24 letters, numbers or underscores'),
  password: z.string().min(10, 'Use at least 10 characters').max(128),
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
type F = z.infer<typeof schema>;

export default function Register() {
  const { control, handleSubmit } = useForm<F>({ resolver: zodResolver(schema), defaultValues: { email: '', username: '', password: '', confirm: '' } });
  const [busy, setBusy] = useState(false);
  const accept = useAuth((s) => s.accept);
  const onSubmit = handleSubmit(async ({ confirm: _c, ...v }) => {
    setBusy(true);
    try {
      const r = await authApi.register(v);
      if (needsVerification(r)) { H.success(); router.push({ pathname: '/verify', params: { email: r.email } }); return; }
      await accept(r); H.success(); track('register');
    } catch (e) { H.warn(); toast.error((e as Error).message); } finally { setBusy(false); }
  });
  return (
    <AuthShell title="Create your account" subtitle="Free forever. No ads, no paywalls.">
      <FadeUp i={1} style={{ gap: 14 }}>
        <FormField control={control} name="username" label="Username" icon="at-outline" autoCapitalize="none" autoCorrect={false} placeholder="0xcipher" />
        <FormField control={control} name="email" label="Email" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com" />
        <FormField control={control} name="password" label="Password" icon="lock-closed-outline" secure autoComplete="new-password" placeholder="At least 10 characters" />
        <FormField control={control} name="confirm" label="Confirm password" icon="shield-checkmark-outline" secure autoComplete="new-password" placeholder="Repeat password" onSubmitEditing={() => void onSubmit()} />
        <NeonButton label="Create Account" icon="rocket-outline" onPress={onSubmit} loading={busy} variant="lime" />
        <Press haptic={false} onPress={() => router.back()} style={{ alignSelf: 'center', padding: 6 }}><Text style={{ color: C.blue, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>Already have an account? Sign in</Text></Press>
      </FadeUp>
    </AuthShell>
  );
}
