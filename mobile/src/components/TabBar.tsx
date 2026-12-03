import React, { useEffect } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { C } from '@/theme/colors';
import { Icon, Press, type IconName } from './ui';
import * as H from '@/lib/haptics';

const META: Record<string, { label: string; icon: IconName; active: IconName }> = {
  index: { label: 'Home', icon: 'home-outline', active: 'home' },
  explore: { label: 'Explore', icon: 'search-outline', active: 'search' },
  calendar: { label: 'Calendar', icon: 'calendar-outline', active: 'calendar' },
  community: { label: 'Community', icon: 'people-outline', active: 'people' },
  profile: { label: 'Profile', icon: 'person-outline', active: 'person' },
};

function Tab({ name, focused, onPress, onLongPress, center }: { name: string; focused: boolean; onPress: () => void; onLongPress: () => void; center: boolean }) {
  const m = META[name]!;
  const p = useSharedValue(focused ? 1 : 0);
  useEffect(() => { p.value = withSpring(focused ? 1 : 0, { damping: 13, stiffness: 190 }); }, [focused, p]);
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(p.value, [0, 1], [0, center ? -2 : -4]) }, { scale: interpolate(p.value, [0, 1], [1, 1.12]) }] }));
  const label = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 1], [0.7, 1]) }));
  return (
    <Press haptic={false} onPress={() => { H.select(); onPress(); }} onLongPress={onLongPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={m.label} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} scale={0.88}>
      {center ? (
        <Animated.View style={[{ marginTop: -26, alignItems: 'center' }, lift]}>
          <LinearGradient colors={focused ? ['#A855F7', '#38BDF8'] : ['#2A2146', '#1A1430']} style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: focused ? '#C4B5FD' : C.line, shadowColor: C.purple, shadowOpacity: focused ? 0.9 : 0.3, shadowRadius: 16, elevation: 12 }}>
            <Icon name={focused ? m.active : m.icon} size={26} color="#fff" />
          </LinearGradient>
          <Animated.Text style={[{ color: focused ? C.text : C.mute, fontFamily: 'Inter_600SemiBold', fontSize: 10, marginTop: 3 }, label]}>{m.label}</Animated.Text>
        </Animated.View>
      ) : (
        <Animated.View style={[{ alignItems: 'center', gap: 3 }, lift]}>
          <Icon name={focused ? m.active : m.icon} size={23} color={focused ? C.purple : C.mute} />
          <Animated.Text style={[{ color: focused ? C.text : C.mute, fontFamily: 'Inter_600SemiBold', fontSize: 10 }, label]}>{m.label}</Animated.Text>
        </Animated.View>
      )}
    </Press>
  );
}

export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets(); const { width } = useWindowDimensions();
  const barW = width - 24; const cell = barW / state.routes.length;
  const x = useSharedValue(state.index * cell);
  useEffect(() => { x.value = withSpring(state.index * cell, { damping: 16, stiffness: 170 }); }, [state.index, cell, x]);
  const ind = useAnimatedStyle(() => ({ transform: [{ translateX: x.value + cell / 2 - 14 }] }));
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: Math.max(insets.bottom, 10) }}>
      <View style={{ height: 66, borderRadius: 28, backgroundColor: 'rgba(14,10,26,0.96)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.35)', flexDirection: 'row', shadowColor: C.purple, shadowOpacity: 0.35, shadowRadius: 20, elevation: 16 }}>
        <Animated.View style={[{ position: 'absolute', bottom: 5, width: 28, height: 3, borderRadius: 2, backgroundColor: C.purple, shadowColor: C.purple, shadowOpacity: 1, shadowRadius: 8 }, ind]} />
        {state.routes.map((r, i) => (
          <Tab key={r.key} name={r.name} center={i === 2} focused={state.index === i}
            onPress={() => { if (state.index !== i) navigateToTab(r.key); }}
            onLongPress={() => undefined} />
        ))}
      </View>
    </View>
  );
}
