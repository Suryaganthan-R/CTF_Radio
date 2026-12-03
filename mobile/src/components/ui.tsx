import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Pressable, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, FadeIn, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming, Easing, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/theme/colors';
import * as H from '@/lib/haptics';

export type IconName = keyof typeof Ionicons.glyphMap;
export const Icon = ({ name, size = 20, color = C.soft }: { name: IconName; size?: number; color?: string }) => <Ionicons name={name} size={size} color={color} />;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Press-scale wrapper with haptic feedback and accessible role. */
export function Press({ children, onPress, style, haptic = true, scale = 0.96, disabled, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean; scale?: number }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={() => { s.value = withSpring(scale, { damping: 18, stiffness: 400 }); }}
      onPressOut={() => { s.value = withSpring(1, { damping: 12, stiffness: 300 }); }}
      onPress={(e) => { if (haptic) H.tap(); onPress?.(e); }}
      style={[a, style, disabled && { opacity: 0.5 }]}
      {...rest}
    >{children as React.ReactNode}</AnimatedPressable>
  );
}

export function Screen({ children, padTop = true, style }: { children: React.ReactNode; padTop?: boolean; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[{ flex: 1, backgroundColor: C.void, paddingTop: padTop ? insets.top : 0 }, style]}>
      <LinearGradient pointerEvents="none" colors={['rgba(124,58,237,0.22)', 'rgba(5,3,10,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 320 }} />
      {/* Android is edge-to-edge (the window does not resize for the keyboard), so every screen must pad itself by the keyboard height or inputs end up hidden behind it. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">{children}</KeyboardAvoidingView>
    </View>
  );
}

export function Glass({ children, style, glow, live, ...rest }: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; glow?: string; live?: boolean } & React.ComponentProps<typeof View>) {
  return (
    <View
      {...rest}
      style={[{ backgroundColor: 'rgba(26,20,48,0.72)', borderRadius: 20, borderWidth: 1, borderColor: live ? 'rgba(57,255,136,0.55)' : 'rgba(168,85,247,0.28)', overflow: 'hidden' },
        glow ? { shadowColor: glow, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 8 } : null, style]}
    >{children}</View>
  );
}

export const Txt = ({ children, className = '', ...p }: { children?: React.ReactNode; className?: string } & React.ComponentProps<typeof Text>) => <Text className={`text-text font-body ${className}`} {...p}>{children}</Text>;

export function FadeUp({ children, i = 0, style }: { children: React.ReactNode; i?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  return <Animated.View style={style} entering={reduce ? undefined : FadeInDown.delay(Math.min(i, 8) * 55).duration(420).springify().damping(16)}>{children}</Animated.View>;
}

type BtnVariant = 'primary' | 'lime' | 'ghost' | 'danger';
export function NeonButton({ label, onPress, icon, variant = 'primary', loading, disabled, style, small }: { label: string; onPress?: () => void; icon?: IconName; variant?: BtnVariant; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const grad = variant === 'lime' ? (['#A3E635', '#C6FF3D'] as const) : variant === 'danger' ? (['#BE123C', '#FF4D6D'] as const) : (['#7C3AED', '#A855F7'] as const);
  const fg = variant === 'lime' ? '#0B0814' : '#fff';
  const pad = small ? 10 : 15;
  const inner = (
    <>{loading ? <ActivityIndicator color={fg} /> : (<>{icon ? <Icon name={icon} size={18} color={variant === 'ghost' ? C.purple : fg} /> : null}<Text style={{ color: variant === 'ghost' ? C.soft : fg, fontFamily: 'Rajdhani_700Bold', fontSize: small ? 15 : 17, letterSpacing: 0.6 }}>{label}</Text></>)}</>
  );
  return (
    <Press onPress={onPress} disabled={disabled || loading} style={style} accessibilityLabel={label}>
      {variant === 'ghost' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: pad, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: 'rgba(26,20,48,0.6)' }}>{inner}</View>
      ) : (
        <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: pad, borderRadius: 14, shadowColor: grad[1], shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>{inner}</LinearGradient>
      )}
    </Press>
  );
}

export function Chip({ label, selected, onPress, color = C.purple, icon }: { label: string; selected?: boolean; onPress?: () => void; color?: string; icon?: IconName }) {
  const p = useSharedValue(selected ? 1 : 0);
  useEffect(() => { p.value = withTiming(selected ? 1 : 0, { duration: 220 }); }, [selected, p]);
  const a = useAnimatedStyle(() => ({ backgroundColor: `rgba(${hexToRgb(color)},${interpolate(p.value, [0, 1], [0.08, 0.28])})`, borderColor: `rgba(${hexToRgb(color)},${interpolate(p.value, [0, 1], [0.25, 0.95])})` }));
  return (
    <Press onPress={() => { H.select(); onPress?.(); }} accessibilityState={{ selected: !!selected }} scale={0.93} haptic={false}>
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 }, a]}>
        {icon ? <Icon name={icon} size={14} color={selected ? color : C.mute} /> : null}
        <Text style={{ color: selected ? '#fff' : C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{label}</Text>
      </Animated.View>
    </Press>
  );
}
/** 'worklet': also called from animated styles, which run on the UI thread (a plain function there crashes the app natively). */
export function hexToRgb(hex: string) { 'worklet'; const h = hex.replace('#', ''); return `${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)}`; }

export const Tag = ({ label, color = C.purple, icon }: { label: string; color?: string; icon?: IconName }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, backgroundColor: `rgba(${hexToRgb(color)},0.14)`, borderWidth: 1, borderColor: `rgba(${hexToRgb(color)},0.4)` }}>
    {icon ? <Icon name={icon} size={11} color={color} /> : null}
    <Text style={{ color, fontFamily: 'Inter_600SemiBold', fontSize: 11 }}>{label}</Text>
  </View>
);

export function Skeleton({ h = 16, w, r = 10, style }: { h?: number; w?: number | `${number}%`; r?: number; style?: StyleProp<ViewStyle> }) {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true); }, [p]);
  const a = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 1], [0.35, 0.8]) }));
  return <Animated.View style={[{ height: h, width: w ?? '100%', borderRadius: r, backgroundColor: C.raised }, a, style]} />;
}
export const EventSkeleton = () => (
  <Glass style={{ padding: 14, gap: 10 }}>
    <View style={{ flexDirection: 'row', gap: 12 }}><Skeleton h={48} w={48} r={14} /><View style={{ flex: 1, gap: 8 }}><Skeleton h={16} w="70%" /><Skeleton h={12} w="45%" /></View></View>
    <View style={{ flexDirection: 'row', gap: 8 }}><Skeleton h={22} w={70} r={8} /><Skeleton h={22} w={60} r={8} /></View>
  </Glass>
);

export function EmptyState({ icon = 'planet-outline', title, body, action }: { icon?: IconName; title: string; body?: string; action?: { label: string; onPress: () => void } }) {
  return (
    <Animated.View entering={FadeIn.duration(400)} style={{ alignItems: 'center', padding: 32, gap: 10 }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(168,85,247,0.12)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.4)' }}><Icon name={icon} size={32} color={C.purple} /></View>
      <Text style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 20, textAlign: 'center' }}>{title}</Text>
      {body ? <Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 14, textAlign: 'center', lineHeight: 20 }}>{body}</Text> : null}
      {action ? <NeonButton label={action.label} onPress={action.onPress} small style={{ marginTop: 8, alignSelf: 'stretch', marginHorizontal: 40 }} /> : null}
    </Animated.View>
  );
}
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : 'Something went wrong';
  const offline = (error as { code?: string } | null)?.code === 'network';
  return <EmptyState icon={offline ? 'cloud-offline-outline' : 'warning-outline'} title={offline ? "You're offline" : 'Could not load'} body={msg} action={onRetry ? { label: 'Try again', onPress: onRetry } : undefined} />;
}

export function SectionHeader({ title, action, onAction, icon, accent = C.purple }: { title: string; action?: string; onAction?: () => void; icon?: IconName; accent?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, marginTop: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{icon ? <Icon name={icon} size={18} color={accent} /> : null}<Text accessibilityRole="header" style={{ color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 20, letterSpacing: 0.4 }}>{title}</Text></View>
      {action ? <Press onPress={onAction} haptic={false}><Text style={{ color: C.purple, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{action}</Text></Press> : null}
    </View>
  );
}

export function Avatar({ name, uri, size = 40 }: { name: string; uri?: string | null; size?: number }) {
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.raised }} accessibilityLabel={`${name} avatar`} />;
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <LinearGradient colors={[`hsl(${hue},70%,45%)`, `hsl(${(hue + 60) % 360},70%,35%)`]} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontFamily: 'Rajdhani_700Bold', fontSize: size * 0.45 }}>{name.slice(0, 1).toUpperCase()}</Text>
    </LinearGradient>
  );
}

export function Field({ label, error, icon, secure, containerStyle, ...p }: TextInputProps & { label?: string; error?: string; icon?: IconName; secure?: boolean; containerStyle?: StyleProp<ViewStyle> }) {
  const [focus, setFocus] = useState(false); const [hide, setHide] = useState(!!secure);
  const f = useSharedValue(0);
  useEffect(() => { f.value = withTiming(focus ? 1 : 0, { duration: 180 }); }, [focus, f]);
  const a = useAnimatedStyle(() => ({ borderColor: error ? C.red : `rgba(168,85,247,${interpolate(f.value, [0, 1], [0.25, 1])})`, shadowOpacity: interpolate(f.value, [0, 1], [0, 0.55]) }));
  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      {label ? <Text style={{ color: C.soft, fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.5 }}>{label.toUpperCase()}</Text> : null}
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, backgroundColor: 'rgba(18,14,31,0.9)', shadowColor: C.purple, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } }, a]}>
        {icon ? <Icon name={icon} size={18} color={focus ? C.purple : C.mute} /> : null}
        <TextInput {...p} secureTextEntry={secure && hide} onFocus={(e) => { setFocus(true); p.onFocus?.(e); }} onBlur={(e) => { setFocus(false); p.onBlur?.(e); }} placeholderTextColor={C.mute} selectionColor={C.purple} accessibilityLabel={label ?? p.placeholder}
          style={[{ flex: 1, color: C.text, fontFamily: 'Inter_400Regular', fontSize: 15, paddingVertical: 14 }, p.multiline ? { minHeight: 90, textAlignVertical: 'top' } : null, p.style]} />
        {secure ? <Press haptic={false} onPress={() => setHide((h) => !h)} accessibilityLabel={hide ? 'Show password' : 'Hide password'}><Icon name={hide ? 'eye-outline' : 'eye-off-outline'} size={18} color={C.mute} /></Press> : null}
      </Animated.View>
      {error ? <Animated.Text entering={FadeIn} style={{ color: C.red, fontFamily: 'Inter_400Regular', fontSize: 12 }}>{error}</Animated.Text> : null}
    </View>
  );
}

/** Animated equalizer; static when the OS asks to reduce motion. */
export function Waveform({ bars = 9, height = 28, color = C.green, active = true, width = 4 }: { bars?: number; height?: number; color?: string; active?: boolean; width?: number }) {
  const reduce = useReducedMotion();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: width * 0.6, height }}>
      {Array.from({ length: bars }).map((_, i) => <Bar key={i} i={i} h={height} color={color} on={active && !reduce} width={width} />)}
    </View>
  );
}
function Bar({ i, h, color, on, width }: { i: number; h: number; color: string; on: boolean; width: number }) {
  const v = useSharedValue(0.25 + ((i * 37) % 10) / 20);
  useEffect(() => {
    if (!on) return;
    const hi = 0.45 + ((i * 53) % 55) / 100; const lo = 0.15 + ((i * 29) % 20) / 100; const d = 280 + ((i * 91) % 380);
    v.value = withRepeat(withSequence(withTiming(hi, { duration: d, easing: Easing.inOut(Easing.quad) }), withTiming(lo, { duration: d, easing: Easing.inOut(Easing.quad) })), -1, true);
  }, [on, i, v]);
  const a = useAnimatedStyle(() => ({ height: Math.max(3, v.value * h) }));
  return <Animated.View style={[{ width, borderRadius: width, backgroundColor: color }, a]} />;
}

export function useProgressValue(target: number, ms = 900): SharedValue<number> {
  const v = useSharedValue(0);
  useEffect(() => { v.value = withTiming(target, { duration: ms, easing: Easing.out(Easing.cubic) }); }, [target, ms, v]);
  return v;
}

export const EventSkeletonList = ({ n = 3 }: { n?: number }) => <View style={{ gap: 12 }}>{Array.from({ length: n }).map((_, i) => <EventSkeleton key={i} />)}</View>;
