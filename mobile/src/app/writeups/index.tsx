import React from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { C } from '@/theme/colors';
import { Glass, Icon, Press, Screen, SectionHeader } from '@/components/ui';
import { Header } from '@/components/Header';
import { WriteupFilters, WriteupResults, useWriteupFilters } from '@/components/WriteupList';
import { WriteupCard } from '@/components/Social';
import { useSavedWriteups } from '@/hooks/queries';

export default function LearningHub() {
  const f = useWriteupFilters(); const saved = useSavedWriteups();
  return (
    <Screen>
      <Header title="Learning Hub" subtitle="Community writeups, searchable by CTF, category and difficulty" right={[{ icon: 'add-circle-outline', label: 'Submit writeup', onPress: () => router.push('/writeups/new') }]} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 80 }} refreshControl={<RefreshControl refreshing={f.query.isRefetching} onRefresh={() => void f.query.refetch()} tintColor={C.purple} />}
        onScroll={({ nativeEvent: n }) => { if (n.layoutMeasurement.height + n.contentOffset.y > n.contentSize.height - 400 && f.query.hasNextPage && !f.query.isFetchingNextPage) void f.query.fetchNextPage(); }} scrollEventThrottle={200}>
        <Press onPress={() => router.push('/writeups/new')}><Glass glow={C.green} style={{ padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', borderColor: 'rgba(57,255,136,0.5)' }}><Icon name="create-outline" size={26} color={C.green} /><View style={{ flex: 1 }}><Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 18 }}>Share what you learned</Text><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 13 }}>Write your own solution in Markdown, or link your blog post.</Text></View></Glass></Press>
        {saved.data?.items.length ? <View><SectionHeader title="Saved writeups" icon="bookmark" accent={C.lime} />{saved.data.items.slice(0, 3).map((w, i) => <View key={w.id} style={{ marginBottom: 10 }}><WriteupCard w={w} index={i} /></View>)}</View> : null}
        <WriteupFilters f={f} />
        <WriteupResults f={f} />
      </ScrollView>
    </Screen>
  );
}
