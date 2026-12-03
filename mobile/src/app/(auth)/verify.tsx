import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AuthShell } from '@/components/AuthShell';
import { Field, NeonButton, Press, FadeUp } from '@/components/ui';
import { authApi } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { toast } from '@/store/toast';
import { C } from '@/theme/colors';
import { track } from '@/lib/monitoring';
import * as H from '@/lib/haptics';

const COOLDOWN = 45;
export default function Verify() {
  const { email = '' } = useLocalSearchParams<{ email: string }>();
  const accept = useAuth((s) => s.accept);
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [wait, setWait] = useState(COOLDOWN);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const submit = async (c = code) => {
    if (!/^\d{6}$/.test(c)) { toast.error('Enter the 6-digit code from your email'); return; }
    setBusy(true);
    try { await accept(await authApi.verifyEmail({ email, code: c })); H.success(); track('register'); } catch (e) { H.warn(); toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const resend = async () => {
    try { await authApi.resendVerification(email); setWait(COOLDOWN); toast.success('If a code is still needed, a new one is on its way'); } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <AuthShell title="Check your email" subtitle={`We sent a 6-digit code to ${email}. It expires in 15 minutes.`}>
      <FadeUp i={1} style={{ gap: 14 }}>
        <Field label="Verification code" icon="keypad-outline" value={code} onChangeText={(t) => { const d = t.replace(/\D/g, '').slice(0, 6); setCode(d); if (d.length === 6) void submit(d); }}
          keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="123456" onSubmitEditing={() => void submit()} />
        <NeonButton label="Verify & continue" icon="checkmark-circle-outline" variant="lime" onPress={() => void submit()} loading={busy} />
        <Press haptic={false} disabled={wait > 0} onPress={() => void resend()} style={{ alignSelf: 'center', padding: 6 }}><Text style={{ color: C.blue, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>{wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}</Text></Press>
        <Press haptic={false} onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))} style={{ alignSelf: 'center', padding: 6 }}><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>Wrong email? Go back</Text></Press>
      </FadeUp>
    </AuthShell>
  );
}
