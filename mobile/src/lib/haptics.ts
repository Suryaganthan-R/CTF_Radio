import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
const on = Platform.OS !== 'web';
export const tap = () => { if (on) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); };
export const thud = () => { if (on) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); };
export const select = () => { if (on) void Haptics.selectionAsync(); };
export const success = () => { if (on) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); };
export const warn = () => { if (on) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); };
