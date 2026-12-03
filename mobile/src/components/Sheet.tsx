import React, { useEffect } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/theme/colors';

/** Bottom sheet: springs up, drag the handle down to dismiss. */
export function Sheet({ visible, onClose, children, maxHeightPct = 0.88 }: { visible: boolean; onClose: () => void; children: React.ReactNode; maxHeightPct?: number }) {
  const { height } = useWindowDimensions(); const insets = useSafeAreaInsets();
  const y = useSharedValue(height);
  useEffect(() => { y.value = visible ? withSpring(0, { damping: 20, stiffness: 190 }) : height; }, [visible, height, y]);
  const close = () => { y.value = withTiming(height, { duration: 220, easing: Easing.in(Easing.cubic) }, (done) => { if (done) scheduleOnRN(onClose); }); };
  const pan = usePanGesture({
    onUpdate: (e) => { 'worklet'; y.value = Math.max(0, e.translationY); },
    onDeactivate: (e) => { 'worklet'; if (e.translationY > 110 || e.velocityY > 900) { y.value = withTiming(height, { duration: 180 }, (d) => { if (d) scheduleOnRN(onClose); }); } else y.value = withSpring(0, { damping: 18 }); },
  });
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={close} statusBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)' }}><Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" /></Animated.View>
        <KeyboardAvoidingView behavior="padding" pointerEvents="box-none">
        <Animated.View style={[{ maxHeight: height * maxHeightPct, backgroundColor: C.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderBottomWidth: 0, borderColor: 'rgba(168,85,247,0.4)', paddingBottom: insets.bottom + 16 }, a]}>
          <GestureDetector gesture={pan}><View style={{ alignItems: 'center', paddingVertical: 12 }}><View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: C.line }} /></View></GestureDetector>
          <View style={{ paddingHorizontal: 20 }}>{children}</View>
        </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}
