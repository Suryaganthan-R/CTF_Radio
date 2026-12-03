import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { C } from '@/theme/colors';
import { splitDuration } from '@/lib/time';
import { useNow } from '@/hooks/useNow';

function Cell({ value, unit, color }: { value: number; unit: string; color: string }) {
  const pop = useSharedValue(1);
  useEffect(() => { pop.value = withSequence(withTiming(1.14, { duration: 90 }), withTiming(1, { duration: 160 })); }, [value, pop]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <View style={{ alignItems: 'center', minWidth: 62 }}>
      <Animated.Text style={[{ color, fontFamily: 'Orbitron_700Bold', fontSize: 30, textShadowColor: color, textShadowRadius: 12 }, a]}>{String(value).padStart(2, '0')}</Animated.Text>
      <Text style={{ color: C.mute, fontFamily: 'Inter_600SemiBold', fontSize: 11, letterSpacing: 1 }}>{unit}</Text>
    </View>
  );
}
export function Countdown({ target, label, color = C.green }: { target: string; label: string; color?: string }) {
  const now = useNow(1000);
  const { d, h, m, s } = splitDuration(+new Date(target) - now);
  return (
    <View accessibilityRole="timer" accessibilityLabel={`${label} ${d} days ${h} hours ${m} minutes`} style={{ alignItems: 'center', gap: 6 }}>
      <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 1.5 }}>{label.toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
        {d > 0 ? <Cell value={d} unit="DAYS" color={color} /> : null}
        <Cell value={h} unit="HRS" color={color} /><Cell value={m} unit="MIN" color={color} /><Cell value={s} unit="SEC" color={color} />
      </View>
    </View>
  );
}
