import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Tokens live in the OS keystore (Keychain / Android Keystore). The localStorage branch exists only so the
// web build can be exercised during development; production targets are native.
const web = Platform.OS === 'web';
export const secureGet = async (k: string) => (web ? globalThis.localStorage?.getItem(k) ?? null : SecureStore.getItemAsync(k));
export const secureSet = async (k: string, v: string) => { if (web) globalThis.localStorage?.setItem(k, v); else await SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }); };
export const secureDel = async (k: string) => { if (web) globalThis.localStorage?.removeItem(k); else await SecureStore.deleteItemAsync(k); };
