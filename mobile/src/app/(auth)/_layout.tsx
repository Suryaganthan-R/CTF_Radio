import { Stack } from 'expo-router';
import { C } from '@/theme/colors';
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.void }, animation: 'slide_from_right' }} />;
}
