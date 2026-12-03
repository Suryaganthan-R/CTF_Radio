import React, { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthShell } from '@/components/AuthShell';
import { FormField } from '@/components/Form';
import { NeonButton, Press, FadeUp, Glass } from '@/components/ui';
import { authApi } from '@/lib/api';
import { toast } from '@/store/toast';
import { C } from '@/theme/colors';

const emailSchema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email') });
const resetSchema = z.object({ token: z.string().trim().min(20, 'Paste the full code from the email'), password: z.string().min(10, 'Use at least 10 characters').max(128) });

export default function Forgot() {
  const [stage, setStage] = useState<'email' | 'code'>('email'); const [busy, setBusy] = useState(false); const [emailOn, setEmailOn] = useState(true);
  const e = useForm<z.infer<typeof emailSchema>>({ resolver: zodResolver(emailSchema), defaultValues: { email: '' } });
  const r = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { token: '', password: '' } });
  const send = e.handleSubmit(async (v) => { setBusy(true); try { const res = await authApi.forgot(v.email); setEmailOn(res.emailEnabled); setStage('code'); } catch (er) { toast.error((er as Error).message); } finally { setBusy(false); } });
  const reset = r.handleSubmit(async (v) => { setBusy(true); try { await authApi.reset(v.token, v.password); toast.success('Password updated. Sign in with your new password.'); router.back(); } catch (er) { toast.error((er as Error).message); } finally { setBusy(false); } });
  return (
    <AuthShell title="Reset password" subtitle={stage === 'email' ? "We'll email you a one-time reset code." : 'Enter the code from your email and choose a new password.'}>
      {stage === 'email' ? (
        <FadeUp style={{ gap: 14 }}>
          <FormField control={e.control} name="email" label="Email" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" placeholder="you@example.com" onSubmitEditing={() => void send()} />
          <NeonButton label="Send reset code" icon="send-outline" onPress={send} loading={busy} />
        </FadeUp>
      ) : (
        <FadeUp style={{ gap: 14 }}>
          {!emailOn ? <Glass style={{ padding: 12 }}><Text style={{ color: C.amber, fontFamily: 'Inter_600SemiBold', fontSize: 12 }}>Email delivery is not configured on this server, so no code was sent. Contact the administrator.</Text></Glass> : <Glass style={{ padding: 12 }}><Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>If an account exists for that email, a code is on its way (valid for 30 minutes).</Text></Glass>}
          <FormField control={r.control} name="token" label="Reset code" icon="key-outline" autoCapitalize="none" autoCorrect={false} placeholder="Paste code" />
          <FormField control={r.control} name="password" label="New password" icon="lock-closed-outline" secure placeholder="At least 10 characters" onSubmitEditing={() => void reset()} />
          <NeonButton label="Update password" icon="checkmark-circle-outline" onPress={reset} loading={busy} variant="lime" />
        </FadeUp>
      )}
      <Press haptic={false} onPress={() => router.back()} style={{ alignSelf: 'center', padding: 6 }}><Text style={{ color: C.blue, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>Back to sign in</Text></Press>
    </AuthShell>
  );
}
