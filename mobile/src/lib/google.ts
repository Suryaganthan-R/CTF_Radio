import { Platform } from 'react-native';
import { GOOGLE_WEB_CLIENT_ID } from './config';

export const googleAvailable = Platform.OS !== 'web' && !!GOOGLE_WEB_CLIENT_ID;
export const googleUnavailableReason = Platform.OS === 'web' ? 'Google sign-in runs in the native app build' : 'Google sign-in is not configured (EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID)';

/** Returns a Google ID token, or null if the user cancelled. The server verifies the token; the app never trusts it. */
export async function googleIdToken(): Promise<string | null> {
  if (!googleAvailable) throw new Error(googleUnavailableReason);
  const { GoogleSignin, isSuccessResponse } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const res = await GoogleSignin.signIn();
  if (!isSuccessResponse(res)) return null;
  return res.data.idToken ?? null;
}
