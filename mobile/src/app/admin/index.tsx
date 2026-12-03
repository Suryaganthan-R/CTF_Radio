import React, { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useMe } from '@/store/auth';
import { C } from '@/theme/colors';
import { Chip, EmptyState, ErrorState, Field, Glass, NeonButton, Press, Screen, Skeleton, Tag } from '@/components/ui';
import { Header } from '@/components/Header';
import { SearchInput, useDebounced } from '@/components/SearchInput';
import { timeAgo } from '@/lib/time';
import { toast } from '@/store/toast';

type Tab = 'health' | 'sync' | 'reports' | 'users' | 'announce' | 'errors' | 'audit';
interface Health { api: { uptimeSec: number; rssMb: number; node: string }; database: { ok: boolean; pingMs: number; replicaSet: string | null; primary: boolean | null; dataSizeMb: number | null; collections: number | null }; sync: { lastSuccessAt: string | null; lastError: string | null; stale: boolean; recentRuns: Run[] }; totals: { users: number; events: number; deviceTokens: number; openReports: number }; errorsLast24h: number }
interface Run { id: string; kind: string; ok: boolean; startedAt: string; fetched: number; inserted: number; updated: number; invalid: number; error: string | null }

const Stat = ({ k, v, color = C.text }: { k: string; v: string | number; color?: string }) => (<View style={{ flex: 1, minWidth: '45%', gap: 2 }}><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>{k}</Text><Text style={{ color, fontFamily: 'Orbitron_700Bold', fontSize: 18 }}>{v}</Text></View>);

export default function Admin() {
  const me = useMe(); const isAdmin = me?.role === 'admin'; const [tab, setTab] = useState<Tab>(isAdmin ? 'health' : 'reports');
  const tabs: [Tab, string][] = isAdmin ? [['health', 'Health'], ['sync', 'Sync'], ['reports', 'Reports'], ['users', 'Users'], ['announce', 'Announce'], ['errors', 'Errors'], ['audit', 'Audit']] : [['reports', 'Reports']];
  if (!me || me.role === 'user') return <Screen><Header title="Admin" /><EmptyState icon="lock-closed-outline" title="Restricted" body="This area is for administrators and moderators." action={{ label: 'Go back', onPress: () => router.back() }} /></Screen>;
  return (
    <Screen>
      <Header title="Admin console" subtitle={`Signed in as ${me.role}`} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{tabs.map(([k, l]) => <Chip key={k} label={l} selected={tab === k} onPress={() => setTab(k)} color={C.red} />)}</ScrollView></View>
      {tab === 'health' ? <HealthTab /> : tab === 'sync' ? <SyncTab /> : tab === 'reports' ? <ReportsTab /> : tab === 'users' ? <UsersTab /> : tab === 'announce' ? <AnnounceTab /> : tab === 'errors' ? <ErrorsTab /> : <AuditTab />}
    </Screen>
  );
}

function Wrap({ q, children }: { q: { isLoading: boolean; error: unknown; refetch: () => unknown; isRefetching: boolean }; children: React.ReactNode }) {
  return <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 80 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={C.purple} />}>{q.isLoading ? <Skeleton h={200} r={20} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : children}</ScrollView>;
}

function HealthTab() {
  const q = useQuery({ queryKey: ['admin', 'health'], queryFn: () => api<Health>('/admin/health'), refetchInterval: 30_000 }); const h = q.data;
  return (
    <Wrap q={q}>{h ? (<>
      <Glass style={{ padding: 14, gap: 12, borderColor: h.database.ok ? C.green : C.red }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 20 }}>Database</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}><Stat k="Status" v={h.database.ok ? 'OK' : 'DOWN'} color={h.database.ok ? C.green : C.red} /><Stat k="Ping" v={`${h.database.pingMs} ms`} /><Stat k="Replica set" v={h.database.replicaSet ?? 'standalone'} /><Stat k="Primary" v={h.database.primary ? 'yes' : 'no'} /><Stat k="Data size" v={h.database.dataSizeMb === null ? 'n/a' : `${h.database.dataSizeMb} MB`} /><Stat k="Collections" v={h.database.collections ?? 'n/a'} /></View></Glass>
      <Glass style={{ padding: 14, gap: 12, borderColor: h.sync.stale ? C.amber : C.green }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 20 }}>CTFtime synchronization</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}><Stat k="Data" v={h.sync.stale ? 'STALE' : 'FRESH'} color={h.sync.stale ? C.amber : C.green} /><Stat k="Last success" v={timeAgo(h.sync.lastSuccessAt)} /></View>{h.sync.lastError ? <Text style={{ color: C.red, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Last error: {h.sync.lastError}</Text> : null}</Glass>
      <Glass style={{ padding: 14, gap: 12 }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 20 }}>Platform</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}><Stat k="Users" v={h.totals.users} /><Stat k="Events synced" v={h.totals.events} /><Stat k="Push devices" v={h.totals.deviceTokens} /><Stat k="Open reports" v={h.totals.openReports} color={h.totals.openReports ? C.amber : C.text} /><Stat k="Errors (24h)" v={h.errorsLast24h} color={h.errorsLast24h ? C.red : C.green} /><Stat k="API uptime" v={`${Math.floor(h.api.uptimeSec / 3600)}h ${Math.floor((h.api.uptimeSec % 3600) / 60)}m`} /><Stat k="Memory" v={`${h.api.rssMb} MB`} /><Stat k="Node" v={h.api.node} /></View></Glass>
    </>) : null}</Wrap>
  );
}
function RunRow({ r }: { r: Run }) {
  return <Glass style={{ padding: 12, gap: 4, borderColor: r.ok ? 'rgba(168,85,247,0.28)' : C.red }}><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Tag label={r.ok ? 'OK' : 'FAILED'} color={r.ok ? C.green : C.red} /><Tag label={r.kind} color={C.purple} /><Text style={{ color: C.mute, fontSize: 12, fontFamily: 'Inter_400Regular' }}>{timeAgo(r.startedAt)}</Text></View><Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 12 }}>fetched {r.fetched} · new {r.inserted} · updated {r.updated} · invalid {r.invalid}</Text>{r.error ? <Text style={{ color: C.red, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{r.error}</Text> : null}</Glass>;
}
function SyncTab() {
  const [failed, setFailed] = useState(false); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'sync', failed], queryFn: () => api<{ items: Run[] }>('/admin/sync/runs', { query: { failed } }) });
  const run = useMutation({ mutationFn: () => api('/admin/sync/run', { method: 'POST' }), onSuccess: () => { toast.success('Sync completed'); void qc.invalidateQueries({ queryKey: ['admin'] }); void qc.invalidateQueries({ queryKey: ['events'] }); }, onError: (e) => toast.error((e as Error).message) });
  return <Wrap q={q}><NeonButton label="Run sync now" icon="sync" loading={run.isPending} onPress={() => run.mutate()} /><View style={{ flexDirection: 'row', gap: 8 }}><Chip label="All runs" selected={!failed} onPress={() => setFailed(false)} /><Chip label="Failures only" selected={failed} onPress={() => setFailed(true)} color={C.red} /></View>{q.data?.items.length ? q.data.items.map((r) => <RunRow key={r.id} r={r} />) : <EmptyState icon="checkmark-circle-outline" title={failed ? 'No failed syncs' : 'No sync runs yet'} />}</Wrap>;
}
function ReportsTab() {
  const q = useQuery({ queryKey: ['admin', 'reports'], queryFn: () => api<{ items: { id: string; targetType: string; targetId: string; reason: string; details: string; reporter: string | null; createdAt: string; target: Record<string, any> | null }[] }>('/admin/reports') }); const qc = useQueryClient();
  const resolve = useMutation({ mutationFn: (v: { id: string; action: 'hide' | 'dismiss' }) => api(`/admin/reports/${v.id}/resolve`, { method: 'POST', body: { action: v.action } }), onSuccess: () => { toast.success('Resolved'); void qc.invalidateQueries({ queryKey: ['admin'] }); }, onError: (e) => toast.error((e as Error).message) });
  return <Wrap q={q}>{q.data?.items.length ? q.data.items.map((r) => (
    <Glass key={r.id} style={{ padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Tag label={r.targetType} color={C.purple} /><Tag label={r.reason} color={C.red} /><Text style={{ color: C.mute, fontSize: 12, fontFamily: 'Inter_400Regular' }}>by {r.reporter ?? '?'} · {timeAgo(r.createdAt)}</Text></View>
      <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 17 }}>{r.target?.title ?? r.target?.name ?? r.target?.username ?? '(content removed)'}</Text>
      {r.target?.body ? <Text numberOfLines={4} style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{r.target.body}</Text> : null}
      {r.details ? <Text style={{ color: C.amber, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Reporter note: {r.details}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}><NeonButton label="Dismiss" variant="ghost" small style={{ flex: 1 }} onPress={() => resolve.mutate({ id: r.id, action: 'dismiss' })} /><NeonButton label="Hide content" variant="danger" small style={{ flex: 1 }} onPress={() => resolve.mutate({ id: r.id, action: 'hide' })} /></View>
    </Glass>)) : <EmptyState icon="shield-checkmark-outline" title="No open reports" body="The community is behaving." />}</Wrap>;
}
function UsersTab() {
  const [s, setS] = useState(''); const ds = useDebounced(s.trim()); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'users', ds], queryFn: () => api<{ items: { id: string; username: string; email: string; role: string; status: string; lastLoginAt: string | null }[] }>('/admin/users', { query: { q: ds || undefined } }) });
  const upd = useMutation({ mutationFn: (v: { id: string; body: object }) => api(`/admin/users/${v.id}`, { method: 'PATCH', body: v.body }), onSuccess: () => { toast.success('Updated'); void qc.invalidateQueries({ queryKey: ['admin', 'users'] }); }, onError: (e) => toast.error((e as Error).message) });
  return <Wrap q={q}><SearchInput value={s} onChangeText={setS} placeholder="Search username or email" />{q.data?.items.map((u) => (
    <Glass key={u.id} style={{ padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{u.username}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{u.email} · last login {timeAgo(u.lastLoginAt)}</Text></View><Tag label={u.role} color={u.role === 'admin' ? C.red : u.role === 'moderator' ? C.amber : C.mute} />{u.status === 'suspended' ? <Tag label="suspended" color={C.red} /> : null}</View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {(['user', 'moderator', 'admin'] as const).filter((r) => r !== u.role).map((r) => <Chip key={r} label={`Make ${r}`} onPress={() => upd.mutate({ id: u.id, body: { role: r } })} color={C.blue} />)}
        <Chip label={u.status === 'active' ? 'Suspend' : 'Reinstate'} onPress={() => upd.mutate({ id: u.id, body: { status: u.status === 'active' ? 'suspended' : 'active' } })} color={u.status === 'active' ? C.red : C.green} />
      </View>
    </Glass>))}</Wrap>;
}
function AnnounceTab() {
  const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [push, setPush] = useState(false); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'ann'], queryFn: () => api<{ items: { id: string; title: string; body: string; active: boolean; pushedAt: string | null }[] }>('/admin/announcements') });
  const create = useMutation({ mutationFn: () => api<{ delivered: number }>('/admin/announcements', { method: 'POST', body: { title, body, push } }), onSuccess: (r) => { toast.success(push ? `Published · ${r.delivered} notified` : 'Published'); setTitle(''); setBody(''); void qc.invalidateQueries({ queryKey: ['admin'] }); void qc.invalidateQueries({ queryKey: ['announcements'] }); }, onError: (e) => toast.error((e as Error).message) });
  const toggle = useMutation({ mutationFn: (v: { id: string; active: boolean }) => api(`/admin/announcements/${v.id}`, { method: 'PATCH', body: { active: v.active } }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['admin'] }); void qc.invalidateQueries({ queryKey: ['announcements'] }); } });
  return <Wrap q={q}>
    <Glass style={{ padding: 14, gap: 10 }}><Field label="Title" value={title} onChangeText={setTitle} maxLength={120} /><Field label="Message" value={body} onChangeText={setBody} multiline maxLength={600} /><View style={{ flexDirection: 'row', gap: 8 }}><Chip label="Also send push" icon="notifications-outline" selected={push} onPress={() => setPush((p) => !p)} color={C.pink} /></View><NeonButton label="Publish announcement" icon="megaphone-outline" variant="lime" disabled={title.length < 3 || body.length < 3} loading={create.isPending} onPress={() => create.mutate()} /></Glass>
    {q.data?.items.map((a) => <Glass key={a.id} style={{ padding: 12, gap: 6 }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 17 }}>{a.title}</Text><Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{a.body}</Text><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Tag label={a.active ? 'Visible' : 'Hidden'} color={a.active ? C.green : C.mute} />{a.pushedAt ? <Tag label="Pushed" color={C.pink} /> : null}<View style={{ flex: 1 }} /><Press onPress={() => toggle.mutate({ id: a.id, active: !a.active })}><Text style={{ color: C.purple, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{a.active ? 'Hide' : 'Show'}</Text></Press></View></Glass>)}
  </Wrap>;
}
function ErrorsTab() {
  const q = useQuery({ queryKey: ['admin', 'errors'], queryFn: () => api<{ items: { id: string; at: string; method: string; path: string; code: string; message: string; requestId: string }[] }>('/admin/errors') });
  return <Wrap q={q}>{q.data?.items.length ? q.data.items.map((e) => <Glass key={e.id} style={{ padding: 12, gap: 3, borderColor: 'rgba(255,77,109,0.4)' }}><Text style={{ color: C.red, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{e.method} {e.path} · {e.code}</Text><Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{e.message}</Text><Text style={{ color: C.mute, fontFamily: 'JetBrainsMono_500Medium', fontSize: 10 }}>{timeAgo(e.at)} · {e.requestId}</Text></Glass>) : <EmptyState icon="checkmark-done-circle-outline" title="No server errors recorded" body="Unhandled API errors from the last 30 days appear here." />}</Wrap>;
}
function AuditTab() {
  const q = useQuery({ queryKey: ['admin', 'audit'], queryFn: () => api<{ items: { id: string; at: string; actor: string | null; action: string; targetType: string | null; targetId: string | null }[] }>('/admin/audit') });
  return <Wrap q={q}>{q.data?.items.map((a) => <Glass key={a.id} style={{ padding: 12, gap: 2 }}><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{a.action}</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{a.actor ?? 'system'} · {timeAgo(a.at)}{a.targetType ? ` · ${a.targetType}` : ''}</Text></Glass>)}</Wrap>;
}
