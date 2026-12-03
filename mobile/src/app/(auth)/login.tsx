import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthShell } from '@/components/AuthShell';
import { FormField } from '@/components/Form';
import { NeonButton, Press, FadeUp } from '@/components/ui';
import { ApiError, authApi } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { toast } from '@/store/toast';
import { C } from '@/theme/colors';
import { googleAvailable, googleIdToken, googleUnavailableReason } from '@/lib/google';
import { track } from '@/lib/monitoring';
import * as H from '@/lib/haptics';

const schema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });
type F = z.infer<typeof schema>;

export default function Login() {
  const { control, handleSubmit } = useForm<F>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });
  const [busy, setBusy] = useState<'pw' | 'google' | null>(null);
  const accept = useAuth((s) => s.accept);
  const onSubmit = handleSubmit(async (v) => {
    setBusy('pw');
    try { await accept(await authApi.login(v)); H.success(); track('login', { method: 'password' }); } catch (e) {
      H.warn();
      if (e instanceof ApiError && e.code === 'email_not_verified') { router.push({ pathname: '/verify', params: { email: v.email } }); toast.info('Enter the code we just emailed you'); }
      else toast.error((e as Error).message);
    } finally { setBusy(null); }
  });
  const google = async () => {
    setBusy('google');
    try { const t = await googleIdToken(); if (t) { await accept(await authApi.google(t)); H.success(); track('login', { method: 'google' }); } } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to track CTFs, teams and writeups.">
      <FadeUp i={1} style={{ gap: 14 }}>
        <FormField control={control} name="email" label="Email" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="you@example.com" />
        <FormField control={control} name="password" label="Password" icon="lock-closed-outline" secure autoComplete="current-password" textContentType="password" placeholder="••••••••••" onSubmitEditing={() => void onSubmit()} />
        <Link href="/forgot" asChild><Press haptic={false} style={{ alignSelf: 'flex-end' }}><Text style={{ color: C.blue, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>Forgot password?</Text></Press></Link>
        <NeonButton label="Sign In" icon="arrow-forward" onPress={onSubmit} loading={busy === 'pw'} variant="lime" />
      </FadeUp>
      <FadeUp i={2} style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1, height: 1, backgroundColor: C.line }} /><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>or continue with</Text><View style={{ flex: 1, height: 1, backgroundColor: C.line }} /></View>
        <NeonButton label="Continue with Google" icon="logo-google" variant="ghost" onPress={google} loading={busy === 'google'} disabled={!googleAvailable} />
        {!googleAvailable ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center' }}>{googleUnavailableReason}</Text> : null}
        <Link href="/register" asChild><NeonButton label="Create Account" icon="person-add-outline" onPress={() => undefined} /></Link>
      </FadeUp>
    </AuthShell>
  );
}
