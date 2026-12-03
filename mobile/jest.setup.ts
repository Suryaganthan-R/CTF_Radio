jest.mock('expo-secure-store', () => { const m = new Map<string, string>(); return { getItemAsync: async (k: string) => m.get(k) ?? null, setItemAsync: async (k: string, v: string) => { m.set(k, v); }, deleteItemAsync: async (k: string) => { m.delete(k); }, AFTER_FIRST_UNLOCK: 0 }; });
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), notificationAsync: jest.fn(), selectionAsync: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => undefined }));
jest.mock('@expo/vector-icons', () => { const R = require('react'); const { Text } = require('react-native'); const Ionicons = (p: { name: string }) => R.createElement(Text, null, p.name); Ionicons.glyphMap = new Proxy({}, { get: () => 0 }); return { Ionicons }; });
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-worklets', () => ({ ...jest.requireActual('react-native-worklets'), getUIRuntimeHolder: () => ({}) }));
