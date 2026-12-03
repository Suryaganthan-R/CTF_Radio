import React, { useState } from 'react';
import { Text } from 'react-native';
import { AuthShell } from '@/components/AuthShell';
import { NeonButton, FadeUp } from '@/components/ui';
import { authApi } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { toast } from '@/store/toast';
import { C } from '@/theme/colors';
import { googleAvailable, googleIdToken, googleUnavailableReason } from '@/lib/google';
import { track } from '@/lib/monitoring';
import * as H from '@/lib/haptics';

export default function Login() {
  const [busy, setBusy] = useState(false);
  const accept = useAuth((s) => s.accept);
  const google = async () => {
    setBusy(true);
    try { const t = await googleIdToken(); if (t) { await accept(await authApi.google(t)); H.success(); track('login', { method: 'google' }); } } catch (e) { H.warn(); toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Welcome" subtitle="Sign in with your Google account to track CTFs, teams and writeups.">
      <FadeUp i={1} style={{ gap: 12 }}>
        <NeonButton label="Continue with Google" icon="logo-google" variant="lime" onPress={google} loading={busy} disabled={!googleAvailable} />
        {!googleAvailable ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center' }}>{googleUnavailableReason}</Text> : null}
        <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center' }}>New here? Signing in with Google creates your account automatically.</Text>
      </FadeUp>
    </AuthShell>
  );
}
