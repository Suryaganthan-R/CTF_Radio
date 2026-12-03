import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, Easing } from 'react-native-reanimated';
import { C } from '@/theme/colors';
import { Icon, Screen, Waveform } from './ui';
import { useEffect } from 'react';

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const r = useSharedValue(-6);
  useEffect(() => { r.value = withRepeat(withSequence(withTiming(6, { duration: 2200, easing: Easing.inOut(Easing.sin) }), withTiming(-6, { duration: 2200, easing: Easing.inOut(Easing.sin) })), -1); }, [r]);
  const tilt = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 48, gap: 18 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={{ alignItems: 'center', gap: 10, marginTop: 12 }}>
            <Animated.View style={[{ width: 84, height: 84, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: C.raised, borderWidth: 2, borderColor: C.purple, shadowColor: C.purple, shadowOpacity: 0.8, shadowRadius: 22, elevation: 12 }, tilt]}><Icon name="radio" size={44} color={C.lime} /></Animated.View>
            <Text style={{ color: C.text, fontFamily: 'Orbitron_700Bold', fontSize: 30, letterSpacing: 1.5 }}>CTF <Text style={{ color: C.lime }}>RADIO</Text></Text>
            <Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 13, letterSpacing: 1 }}>Tune In. Compete. Conquer.</Text>
            <Waveform bars={15} height={22} />
          </View>
          <View style={{ gap: 4, marginTop: 6 }}>
            <Text accessibilityRole="header" style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 26 }}>{title}</Text>
            {subtitle ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 14 }}>{subtitle}</Text> : null}
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
