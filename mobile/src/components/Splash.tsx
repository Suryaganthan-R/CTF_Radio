import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeOut, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { C } from '@/theme/colors';
import { Icon, Waveform } from './ui';

function Ring({ delay }: { delay: number }) {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400 }), -1)); }, [delay, p]);
  const a = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 1], [0.55, 0]), transform: [{ scale: interpolate(p.value, [0, 1], [0.5, 3.2]) }] }));
  return <Animated.View style={[{ position: 'absolute', width: 140, height: 140, borderRadius: 70, borderWidth: 1.5, borderColor: C.purple }, a]} />;
}
export function AnimatedSplash() {
  const s = useSharedValue(0.6); const o = useSharedValue(0);
  useEffect(() => { s.value = withSpring(1, { damping: 9, stiffness: 120 }); o.value = withTiming(1, { duration: 700 }); }, [s, o]);
  const logo = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: o.value }));
  const load = useSharedValue(0);
  useEffect(() => { load.value = withRepeat(withSequence(withTiming(1, { duration: 1100 }), withTiming(0.15, { duration: 0 })), -1); }, [load]);
  const bar = useAnimatedStyle(() => ({ width: `${load.value * 100}%` }));
  return (
    <Animated.View exiting={FadeOut.duration(450)} style={{ position: 'absolute', inset: 0, backgroundColor: C.void, alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
      <LinearGradient colors={['rgba(124,58,237,0.35)', 'rgba(5,3,10,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 420 }} />
      <View style={{ alignItems: 'center', justifyContent: 'center', height: 200 }}><Ring delay={0} /><Ring delay={800} /><Ring delay={1600} />
        <Animated.View style={[{ width: 108, height: 108, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: C.raised, borderWidth: 2, borderColor: C.purple, shadowColor: C.purple, shadowOpacity: 0.9, shadowRadius: 28, elevation: 16 }, logo]}>
          <Icon name="radio" size={56} color={C.lime} />
        </Animated.View></View>
      <Animated.View style={[{ alignItems: 'center', gap: 6 }, logo]}>
        <Text style={{ color: C.text, fontFamily: 'Orbitron_700Bold', fontSize: 34, letterSpacing: 2 }}>CTF <Text style={{ color: C.lime }}>RADIO</Text></Text>
        <Text style={{ color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 14, letterSpacing: 1 }}>Tune In. Compete. Conquer.</Text>
      </Animated.View>
      <View style={{ position: 'absolute', bottom: 110, alignItems: 'center', gap: 14 }}>
        <Waveform bars={13} height={30} />
        <View style={{ width: 180, height: 4, borderRadius: 2, backgroundColor: C.raised, overflow: 'hidden' }}><Animated.View style={[{ height: 4, backgroundColor: C.green, borderRadius: 2 }, bar]} /></View>
        <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Tuning into the cyber waves…</Text>
      </View>
    </Animated.View>
  );
}
