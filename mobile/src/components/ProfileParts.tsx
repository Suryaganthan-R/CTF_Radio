import React from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { C } from '@/theme/colors';
import { Glass, Icon, useProgressValue, type IconName } from './ui';

const ICONS: Record<string, IconName> = { bookmark: 'bookmark', albums: 'albums', radio: 'radio', shield: 'shield-checkmark', 'document-text': 'document-text', library: 'library', people: 'people', chatbubbles: 'chatbubbles', flame: 'flame' };
const COLORS = ['#FBBF24', '#39FF88', '#38BDF8', '#A855F7', '#F472B6', '#C6FF3D', '#FF4D6D', '#7C3AED', '#FB923C'];

export function Badge({ k, title, icon, unlocked, i, desc }: { k: string; title: string; icon: string; unlocked: boolean; i: number; desc?: string }) {
  const c = COLORS[i % COLORS.length]!;
  return (
    <View accessibilityLabel={`${title}${unlocked ? ', unlocked' : ', locked'}${desc ? '. ' + desc : ''}`} key={k} style={{ width: '31%', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 62, height: 62, borderRadius: 20, transform: [{ rotate: '45deg' }], alignItems: 'center', justifyContent: 'center', backgroundColor: unlocked ? `${c}22` : C.raised, borderWidth: 2, borderColor: unlocked ? c : C.line, shadowColor: c, shadowOpacity: unlocked ? 0.8 : 0, shadowRadius: 14 }}>
        <View style={{ transform: [{ rotate: '-45deg' }] }}><Icon name={unlocked ? (ICONS[icon] ?? 'ribbon') : 'lock-closed'} size={24} color={unlocked ? c : C.mute} /></View>
      </View>
      <Text numberOfLines={2} style={{ color: unlocked ? C.text : C.mute, fontFamily: 'Inter_600SemiBold', fontSize: 11, textAlign: 'center', marginTop: 8 }}>{title}</Text>
    </View>
  );
}

export function LevelBar({ level, progress, points, next }: { level: number; progress: number; points: number; next: number }) {
  const p = useProgressValue(Math.max(0.03, Math.min(1, progress)), 1100);
  const a = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return (
    <Glass style={{ padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="star" size={18} color={C.lime} /><Text style={{ color: C.text, fontFamily: 'Orbitron_700Bold', fontSize: 16 }}>Lv. {level}</Text></View>
        <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{points} / {next} activity pts</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.raised, overflow: 'hidden' }}><Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: C.green, shadowColor: C.green, shadowOpacity: 1, shadowRadius: 8 }, a]} /></View>
      <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 11 }}>Activity level from your verified actions in CTF Radio. It is not a skill rating or a CTFtime rank.</Text>
    </Glass>
  );
}
