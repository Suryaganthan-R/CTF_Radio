import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { C } from '@/theme/colors';
import { Icon, Press, type IconName } from './ui';

export function Header({ title, back = true, right, subtitle }: { title: string; back?: boolean; subtitle?: string; right?: { icon: IconName; label: string; onPress: () => void; color?: string; badge?: boolean }[] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 }}>
      {back ? <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} accessibilityLabel="Go back" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}><Icon name="chevron-back" size={22} color={C.text} /></Press> : null}
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 26 }}>{title}</Text>
        {subtitle ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{subtitle}</Text> : null}
      </View>
      {right?.map((r) => <Press key={r.label} onPress={r.onPress} accessibilityLabel={r.label} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}><Icon name={r.icon} size={20} color={r.color ?? C.soft} />{r.badge ? <View style={{ position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: C.red }} /> : null}</Press>)}
    </View>
  );
}
