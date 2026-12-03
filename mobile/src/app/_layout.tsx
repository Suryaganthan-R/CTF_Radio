import '../../global.css';
import React, { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { Orbitron_700Bold } from '@expo-google-fonts/orbitron';
import { Rajdhani_700Bold } from '@expo-google-fonts/rajdhani';
import { Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono';
import { queryClient, persistOptions } from '@/lib/queryClient';
import { useAuth } from '@/store/auth';
import { AnimatedSplash } from '@/components/Splash';
import { ToastHost, OfflineBanner } from '@/components/Feedback';
import { C } from '@/theme/colors';
import { initMonitoring, wrapRoot, identify, resetAnalytics } from '@/lib/monitoring';
import { installCrashGuard } from '@/lib/crashGuard';
import { Text, View } from 'react-native';
import { Press } from '@/components/ui';
import { registerForPush, routeFromNotification } from '@/lib/push';
import { onlineManager } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';

initMonitoring();
installCrashGuard();
void SplashScreen.preventAutoHideAsync();
onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false)));

function Root() {
  const [fontsLoaded] = useFonts({ Orbitron_700Bold, Rajdhani_700Bold, Inter_400Regular, Inter_600SemiBold, JetBrainsMono_500Medium });
  const status = useAuth((s) => s.status); const userId = useAuth((s) => s.user?.id);
  const [minDelay, setMinDelay] = useState(false);

  useEffect(() => { void useAuth.getState().hydrate(); const t = setTimeout(() => setMinDelay(true), 1600); return () => clearTimeout(t); }, []);
  useEffect(() => { if (fontsLoaded) void SplashScreen.hideAsync(); }, [fontsLoaded]);
  useEffect(() => { if (userId) { identify(userId); void registerForPush(); } else resetAnalytics(); }, [userId]);
  // Refresh unread badge / lists when returning to the app.
  useEffect(() => { const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && useAuth.getState().status === 'signedIn') void queryClient.invalidateQueries({ queryKey: ['unread'] }); }); return () => sub.remove(); }, []);
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => routeFromNotification(r.notification.request.content.data as Record<string, unknown>));
    return () => sub.remove();
  }, []);

  const ready = fontsLoaded && status !== 'loading' && minDelay;
  const signedIn = status === 'signedIn';
  return (
    <>
      <StatusBar style="light" />
      {ready ? (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.void }, animation: 'slide_from_right' }}>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
            <Stack.Screen name="event/[id]" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="saved" />
            <Stack.Screen name="teams/index" />
            <Stack.Screen name="teams/new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="teams/[id]" />
            <Stack.Screen name="teams/edit/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="teams/analytics/[id]" />
            <Stack.Screen name="teams/result/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="recruitment/new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="community/new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="community/post/[id]" />
            <Stack.Screen name="writeups/index" />
            <Stack.Screen name="writeups/new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="writeups/[id]" />
            <Stack.Screen name="profile/[username]" />
            <Stack.Screen name="profile/edit" options={{ presentation: 'modal' }} />
            <Stack.Screen name="search" options={{ animation: 'fade' }} />
            <Stack.Screen name="admin/index" />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
          </Stack.Protected>
        </Stack>
      ) : null}
      {!ready ? <AnimatedSplash /> : null}
      <ToastHost />
      {signedIn ? <OfflineBanner /> : null}
    </>
  );
}
function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.void }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}><Root /></PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
export default wrapRoot(RootLayout);

/** Shown instead of closing the app when a screen throws while rendering. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.void, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
      <Text style={{ color: C.text, fontFamily: 'Orbitron_700Bold', fontSize: 20 }}>Signal lost</Text>
      <Text style={{ color: C.soft, fontSize: 14, textAlign: 'center' }}>This screen hit a problem, but the app is still running.</Text>
      <Text selectable style={{ color: C.mute, fontSize: 12, textAlign: 'center' }}>{String(error?.message ?? error).slice(0, 300)}</Text>
      <Press onPress={() => void retry()} accessibilityLabel="Try again" style={{ paddingVertical: 12, paddingHorizontal: 28, borderRadius: 14, backgroundColor: '#7C3AED' }}>
        <Text style={{ color: '#fff', fontSize: 16, fontFamily: 'Rajdhani_700Bold' }}>Try again</Text>
      </Press>
    </View>
  );
}
