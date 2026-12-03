import React from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/store/toast';
import { C } from '@/theme/colors';
import { Icon, Press, type IconName } from './ui';
import { useOnline } from '@/hooks/useOnline';
import { timeAgo } from '@/lib/time';
import type { SyncMeta } from '@/lib/types';

export function ToastHost() {
  const toasts = useToast((s) => s.toasts); const dismiss = useToast((s) => s.dismiss); const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, gap: 8, zIndex: 100 }}>
      {toasts.map((t) => {
        const color = t.kind === 'error' ? C.red : t.kind === 'success' ? C.green : C.blue;
        const icon: IconName = t.kind === 'error' ? 'alert-circle' : t.kind === 'success' ? 'checkmark-circle' : 'information-circle';
        return (
          <Animated.View key={t.id} entering={FadeInUp.springify().damping(15)} exiting={FadeOutUp.duration(200)}>
            <Press haptic={false} onPress={() => dismiss(t.id)} accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, backgroundColor: 'rgba(18,14,31,0.97)', borderWidth: 1, borderColor: color, shadowColor: color, shadowOpacity: 0.5, shadowRadius: 14, elevation: 10 }}>
              <Icon name={icon} size={20} color={color} /><Text style={{ color: C.text, fontFamily: 'Inter_600SemiBold', fontSize: 13, flex: 1 }}>{t.text}</Text>
            </Press>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** Honest data-freshness indicator: distinguishes live, stale and offline-cached data. */
export function SyncBadge({ sync, style }: { sync?: SyncMeta; style?: object }) {
  const online = useOnline();
  if (!sync) return null;
  const tone = !online ? { c: C.red, i: 'cloud-offline-outline' as IconName, t: `Offline · showing events last synced ${timeAgo(sync.lastSuccessAt)}` }
    : sync.stale ? { c: C.amber, i: 'time-outline' as IconName, t: sync.lastSuccessAt ? `Event data may be outdated · last sync ${timeAgo(sync.lastSuccessAt)}` : 'Event data has not been synced yet' }
    : { c: C.green, i: 'radio-outline' as IconName, t: `Live data · synced ${timeAgo(sync.lastSuccessAt)}` };
  return (
    <View accessibilityRole="text" style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: `${tone.c}18`, borderWidth: 1, borderColor: `${tone.c}55` }, style]}>
      <Icon name={tone.i} size={13} color={tone.c} /><Text style={{ color: tone.c, fontFamily: 'Inter_600SemiBold', fontSize: 11 }}>{tone.t}</Text>
    </View>
  );
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <Animated.View entering={SlideInDown} exiting={SlideOutDown} style={{ position: 'absolute', bottom: 96, alignSelf: 'center', zIndex: 50, flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,77,109,0.16)', borderWidth: 1, borderColor: C.red }}>
      <Icon name="cloud-offline-outline" size={14} color={C.red} /><Text style={{ color: C.red, fontFamily: 'Inter_600SemiBold', fontSize: 12 }}>You're offline · showing saved data</Text>
    </Animated.View>
  );
}
