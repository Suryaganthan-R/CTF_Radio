import React, { useEffect, useRef, useState } from 'react';
import { Text, type TextStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/** Count-up number (eased). Shows the final value immediately when reduced motion is on. */
export function AnimatedNumber({ value, style, duration = 900, format }: { value: number; style?: TextStyle; duration?: number; format?: (n: number) => string }) {
  const reduce = useReducedMotion(); const [v, setV] = useState(reduce ? value : 0); const from = useRef(0);
  useEffect(() => {
    if (reduce) { setV(value); return; }
    const start = Date.now(); const a = from.current; let raf = 0;
    const tick = () => { const t = Math.min(1, (Date.now() - start) / duration); const e = 1 - Math.pow(1 - t, 3); const cur = a + (value - a) * e; setV(cur); from.current = cur; if (t < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [value, duration, reduce]);
  return <Text style={style}>{format ? format(v) : String(Math.round(v))}</Text>;
}
