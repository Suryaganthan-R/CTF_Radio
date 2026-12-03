import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, Switch, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth, useMe } from '@/store/auth';
import { C } from '@/theme/colors';
import { Chip, Field, Glass, Icon, NeonButton, Press, Screen, SectionHeader } from '@/components/ui';
import { Header } from '@/components/Header';
import { Sheet } from '@/components/Sheet';
import { REMINDER_OPTIONS, timeAgo } from '@/lib/time';
import { pushStateLabel, registerForPush, unregisterPush, type PushState } from '@/lib/push';
import type { Me } from '@/lib/types';
import { toast } from '@/store/toast';
import { resetAnalytics } from '@/lib/monitoring';

const PREFS: { k: keyof Me['notificationPrefs']; label: string; hint: string }[] = [
  { k: 'reminders', label: 'Event reminders', hint: 'Reminders you set before a CTF starts' },
  { k: 'startingSoon', label: 'Starting soon', hint: 'Saved CTFs beginning within 15 minutes' },
  { k: 'savedEventUpdates', label: 'Saved event updates', hint: 'Schedule or detail changes to events you saved' },
  { k: 'teamInvites', label: 'Team invitations & requests', hint: 'Invites, join requests and approvals' },
  { k: 'recruitment', label: 'Team recruitment updates', hint: 'Activity on your recruitment posts' },
  { k: 'community', label: 'Community interactions', hint: 'Likes, comments and achievements' },
  { k: 'announcements', label: 'Platform announcements', hint: 'Important news from CTF Radio' },
];

export default function Settings() {
  const me = useMe()!; const setUser = useAuth((s) => s.setUser); const signOut = useAuth((s) => s.signOut); const qc = useQueryClient();
  const [push, setPush] = useState<PushState | 'checking'>('checking');
  useEffect(() => { void registerForPush().then(setPush); }, []);
  const patch = useMutation({ mutationFn: (b: object) => api<{ user: Me }>('/me', { method: 'PATCH', body: b }), onSuccess: (r) => setUser(r.user), onError: (e) => toast.error((e as Error).message) });
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => api<{ items: { id: string; device: string | null; ip: string | null; createdAt: string }[] }>('/auth/sessions') });
  const [pwSheet, setPwSheet] = useState(false); const [cur, setCur] = useState(''); const [next, setNext] = useState(''); const [busy, setBusy] = useState<string | null>(null);
  const [delSheet, setDelSheet] = useState(false); const [delPw, setDelPw] = useState('');
  const togglePref = (k: keyof Me['notificationPrefs'], v: boolean) => { setUser({ ...me, notificationPrefs: { ...me.notificationPrefs, [k]: v } }); patch.mutate({ notificationPrefs: { [k]: v } }); };
  const toggleDefault = (m: number) => { const cur = me.defaultReminderMinutes; const n = cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m].sort((a, b) => a - b); setUser({ ...me, defaultReminderMinutes: n }); patch.mutate({ defaultReminderMinutes: n }); };
  const changePw = async () => { setBusy('pw'); try { await api('/auth/change-password', { method: 'POST', body: { currentPassword: me.hasPassword ? cur : undefined, newPassword: next } }); toast.success('Password changed. Please sign in again.'); setPwSheet(false); await signOut(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); } };
  const del = async () => { setBusy('del'); try { await api('/auth/delete-account', { method: 'POST', body: { password: delPw } }); toast.success('Your account was deleted'); await unregisterPush(); resetAnalytics(); await signOut(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); } };
  const logoutAll = async () => { setBusy('all'); try { await api('/auth/logout-all', { method: 'POST' }); toast.success('Signed out everywhere'); await signOut(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); } };
  return (
    <Screen>
      <Header title="Settings" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 80 }}>
        <View><SectionHeader title="Notifications" icon="notifications" accent={C.pink} />
          <Glass style={{ padding: 14, gap: 6, marginBottom: 10, borderColor: push === 'registered' ? C.green : C.amber }}>
            <Text style={{ color: push === 'registered' ? C.green : C.amber, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{push === 'checking' ? 'Checking push status…' : pushStateLabel[push]}</Text>
            {push === 'denied' ? <Press onPress={() => void Linking.openSettings()}><Text style={{ color: C.blue, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>Open system settings</Text></Press> : null}
            {push !== 'registered' && push !== 'checking' && push !== 'denied' ? <Press onPress={() => void registerForPush().then(setPush)}><Text style={{ color: C.blue, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>Retry</Text></Press> : null}
          </Glass>
          <Glass style={{ paddingHorizontal: 14 }}>{PREFS.map((p, i) => (
            <View key={p.k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: C.lineSoft }}>
              <View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>{p.label}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{p.hint}</Text></View>
              <Switch value={me.notificationPrefs[p.k]} onValueChange={(v) => togglePref(p.k, v)} trackColor={{ true: C.violet, false: C.line }} thumbColor={me.notificationPrefs[p.k] ? C.green : C.mute} accessibilityLabel={p.label} />
            </View>))}</Glass>
          <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5, marginTop: 14, marginBottom: 8 }}>DEFAULT REMINDER TIMES</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{REMINDER_OPTIONS.map((o) => <Chip key={o.m} label={o.label} selected={me.defaultReminderMinutes.includes(o.m)} onPress={() => toggleDefault(o.m)} color={C.pink} />)}</View>
        </View>

        <View><SectionHeader title="Privacy" icon="lock-closed" accent={C.blue} />
          <Glass style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>Public profile</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Let other members view your profile</Text></View><Switch value={me.publicProfile} onValueChange={(v) => { setUser({ ...me, publicProfile: v }); patch.mutate({ publicProfile: v }); }} trackColor={{ true: C.violet, false: C.line }} thumbColor={me.publicProfile ? C.green : C.mute} /></Glass></View>

        <View><SectionHeader title="Security" icon="shield-checkmark" accent={C.green} />
          <View style={{ gap: 10 }}>
            <NeonButton label={me.hasPassword ? 'Change password' : 'Set a password'} icon="key-outline" variant="ghost" onPress={() => setPwSheet(true)} />
            <Glass style={{ padding: 14, gap: 8 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 14 }}>Active sessions</Text>
              {(sessions.data?.items ?? []).map((s) => <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="phone-portrait-outline" size={18} color={C.purple} /><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{s.device ?? 'Unknown device'}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>Signed in {timeAgo(s.createdAt)}</Text></View><Press onPress={() => void api(`/auth/sessions/${s.id}`, { method: 'DELETE' }).then(() => { toast.success('Session revoked'); void qc.invalidateQueries({ queryKey: ['sessions'] }); })}><Text style={{ color: C.red, fontFamily: 'Inter_600SemiBold', fontSize: 12 }}>Revoke</Text></Press></View>)}
            </Glass>
            <NeonButton label="Sign out everywhere" icon="log-out-outline" variant="ghost" loading={busy === 'all'} onPress={logoutAll} />
            <NeonButton label="Sign out" icon="log-out-outline" onPress={() => void unregisterPush().then(() => signOut())} />
          </View>
        </View>

        <View><SectionHeader title="Danger zone" icon="warning" accent={C.red} />
          <NeonButton label="Delete my account" icon="trash-outline" variant="danger" onPress={() => setDelSheet(true)} />
          <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 6 }}>Permanently removes your profile, bookmarks, reminders, posts, writeups, comments and team memberships. This cannot be undone.</Text></View>
        <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center' }}>CTF Radio {Constants.expoConfig?.version} · Free, no ads · Event data from CTFtime.org</Text>
      </ScrollView>
      <Sheet visible={pwSheet} onClose={() => setPwSheet(false)}><View style={{ gap: 12 }}>
        <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 24 }}>{me.hasPassword ? 'Change password' : 'Set a password'}</Text>
        {me.hasPassword ? <Field label="Current password" secure value={cur} onChangeText={setCur} /> : null}
        <Field label="New password (10+ characters)" secure value={next} onChangeText={setNext} />
        <NeonButton label="Update password" icon="checkmark" variant="lime" loading={busy === 'pw'} disabled={next.length < 10} onPress={changePw} />
      </View></Sheet>
      <Sheet visible={delSheet} onClose={() => setDelSheet(false)}><View style={{ gap: 12 }}>
        <Text style={{ color: C.red, fontFamily: 'Rajdhani_700Bold', fontSize: 24 }}>Delete account?</Text>
        <Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 14 }}>This is permanent. Enter your password to confirm.</Text>
        <Field label="Password" secure value={delPw} onChangeText={setDelPw} />
        <NeonButton label="Permanently delete" icon="trash-outline" variant="danger" loading={busy === 'del'} disabled={!delPw} onPress={del} />
      </View></Sheet>
    </Screen>
  );
}
