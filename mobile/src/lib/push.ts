import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { api } from './api';

export type PushState = 'registered' | 'denied' | 'unsupported' | 'not_configured' | 'error';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

let currentToken: string | null = null;
export const getPushToken = () => currentToken;

/** Requests permission, obtains an Expo push token and registers it with the backend. Never throws. */
export async function registerForPush(): Promise<PushState> {
  try {
    if (Platform.OS === 'web' || !Device.isDevice) return 'unsupported';
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'CTF Radio', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 200, 120, 200], lightColor: '#A855F7' });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return 'denied';
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId || projectId.startsWith('REPLACE')) return 'not_configured';
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    currentToken = token;
    await api('/me/devices', { method: 'PUT', body: { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' } });
    return 'registered';
  } catch { return 'error'; }
}
export async function unregisterPush() {
  if (currentToken) { await api('/me/devices', { method: 'DELETE', body: { token: currentToken } }).catch(() => undefined); currentToken = null; }
}
export const pushStateLabel: Record<PushState, string> = {
  registered: 'Push notifications are on for this device', denied: 'Notifications are blocked in system settings',
  unsupported: 'Push needs a physical device build', not_configured: 'Push is not configured for this build (EAS project ID missing)', error: 'Could not register for push notifications',
};

/** Deep-link a tapped notification to the right screen. */
/** `fallback: false` is used from the notifications list itself so tapping an item with no target screen does nothing instead of stacking another list. */
export function routeFromNotification(data: Record<string, unknown> | undefined, opts: { fallback?: boolean } = {}) {
  if (!data) return;
  if (typeof data.eventId === 'string') router.push({ pathname: '/event/[id]', params: { id: data.eventId } });
  else if (typeof data.teamId === 'string') router.push({ pathname: '/teams/[id]', params: { id: data.teamId } });
  else if (data.type === 'post' && typeof data.id === 'string') router.push({ pathname: '/community/post/[id]', params: { id: data.id } });
  else if (data.type === 'writeup' && typeof data.id === 'string') router.push({ pathname: '/writeups/[id]', params: { id: data.id } });
  else if (opts.fallback !== false) router.navigate('/notifications'); // navigate (not push): reuse the list if it is already in the stack
}
