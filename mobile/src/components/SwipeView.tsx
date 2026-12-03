import React from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as H from '@/lib/haptics';

/** Horizontal swipe navigation (month/week/day). Content slides out, the callback fires, then the new content slides in. */
export function SwipeView({ children, onPrev, onNext }: { children: React.ReactNode; onPrev: () => void; onNext: () => void }) {
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const commit = (dir: 1 | -1) => { H.select(); if (dir === 1) onNext(); else onPrev(); };
  const pan = usePanGesture({
    activeOffsetX: [-18, 18], failOffsetY: [-14, 14],
    onUpdate: (e) => { 'worklet'; x.value = e.translationX * 0.6; },
    onDeactivate: (e) => {
      'worklet';
      if (Math.abs(e.translationX) > 70 || Math.abs(e.velocityX) > 700) {
        const dir = e.translationX < 0 ? 1 : -1;
        x.value = withTiming(-dir * width * 0.5, { duration: 130 }, () => { scheduleOnRN(commit, dir as 1 | -1); x.value = dir * width * 0.4; x.value = withSpring(0, { damping: 20, stiffness: 220 }); });
      } else x.value = withSpring(0, { damping: 20 });
    },
  });
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], opacity: 1 - Math.min(0.6, Math.abs(x.value) / width) }));
  return <GestureDetector gesture={pan}><Animated.View style={a}>{children}</Animated.View></GestureDetector>;
}
