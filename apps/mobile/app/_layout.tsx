import { StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import i18n from '@/i18n';
import { queryClient } from '@/lib/queryClient';
import { AuthProvider, useAuthStatus } from '@/features/auth';

/**
 * Session guard: each area is only reachable in its auth state. When a guard turns false (e.g.
 * sign-out) the router falls back to `index`, which redirects to the allowed area.
 */
function RootNavigator() {
  const status = useAuthStatus();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'needsConsent'}>
        <Stack.Screen name="consent" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'needsOnboarding'}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'ready'}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" />
      {/* Always reachable, like auth/callback: a password-reset link leaves the user with a
          temporary recovery session (so `status` is signed-in-shaped, not `signedOut`), and
          they must land here regardless of what the guard would otherwise show. */}
      <Stack.Screen name="auth/new-password" />
      {/* Always reachable (like auth/callback): the terms/privacy text is read from sign-up
          (signed out) and from the consent screen (needsConsent), two different guard states. */}
      <Stack.Screen name="legal/terms" />
      <Stack.Screen name="legal/privacy" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <StatusBar style="auto" />
            <RootNavigator />
          </AuthProvider>
        </QueryClientProvider>
      </I18nextProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
