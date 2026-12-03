import React, { useEffect, useMemo } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withDelay, withTiming, Easing } from 'react-native-reanimated';
import { C } from '@/theme/colors';
import { addDays, dayKey, startOfDay } from '@/lib/time';

const ARect = Animated.createAnimatedComponent(Rect);
function Bar({ x, w, h, max, i, base }: { x: number; w: number; h: number; max: number; i: number; base: number }) {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withDelay(i * 14, withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) })); }, [i, p]);
  const props = useAnimatedProps(() => { const bh = Math.max(h > 0 ? 3 : 0, (h / max) * (base - 6) * p.value); return { y: base - bh, height: bh }; });
  return <ARect x={x} width={w} rx={w / 2.5} fill="url(#bar)" animatedProps={props} />;
}

/** Last-N-days activity chart. Days without activity are real zeros here: the server records every action. */
export function ActivityChart({ data, days = 30, height = 110 }: { data: { _id: string; n: number }[]; days?: number; height?: number }) {
  const series = useMemo(() => {
    const map = new Map(data.map((d) => [d._id, d.n])); const start = startOfDay(new Date());
    return Array.from({ length: days }, (_, i) => { const d = addDays(start, i - (days - 1)); return { k: dayKey(d), n: map.get(dayKey(d)) ?? 0 }; });
  }, [data, days]);
  const max = Math.max(1, ...series.map((s) => s.n));
  const W = 300; const slot = W / days; const w = Math.max(3, slot * 0.62);
  const total = series.reduce((a, s) => a + s.n, 0);
  return (
    <View accessibilityLabel={`Activity over the past ${days} days: ${total} actions`}>
      <Svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none">
        <Defs><LinearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.green} /><Stop offset="1" stopColor={C.violet} /></LinearGradient></Defs>
        <Rect x={0} y={height - 1} width={W} height={1} fill={C.line} />
        {series.map((s, i) => <Bar key={s.k} i={i} x={i * slot + (slot - w) / 2} w={w} h={s.n} max={max} base={height - 2} />)}
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}><Text style={{ color: C.mute, fontSize: 11, fontFamily: 'Inter_400Regular' }}>{days}d ago</Text><Text style={{ color: C.mute, fontSize: 11, fontFamily: 'Inter_400Regular' }}>{total === 0 ? 'No activity yet' : `${total} actions · peak ${max}/day`}</Text><Text style={{ color: C.mute, fontSize: 11, fontFamily: 'Inter_400Regular' }}>Today</Text></View>
    </View>
  );
}
