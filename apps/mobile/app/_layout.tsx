import { Stack } from 'expo-router';
import { MobileAuthProvider } from '../src/lib/auth-context';
import { VisitorRingOverlay } from '../src/components/VisitorRingOverlay';

export default function RootLayout() {
  return (
    <MobileAuthProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="gate" />
        <Stack.Screen name="daily-help" />
        <Stack.Screen name="payments" />
      </Stack>
      <VisitorRingOverlay />
    </MobileAuthProvider>
  );
}
