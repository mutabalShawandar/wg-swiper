import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Text, useTheme } from '@/ui';
import { useOwnProfile } from './hooks';
import { useSession } from './sessionStore';
import { SignOutButton } from './SignOutButton';

export type AuthStatus = 'loading' | 'signedOut' | 'needsOnboarding' | 'ready' | 'error';

/**
 * Single source of truth for where a user may be. The root layout turns this into
 * `Stack.Protected` guards, so deep links cannot skip sign-in or onboarding.
 */
export function useAuthStatus(): AuthStatus {
  const { session, loading } = useSession();
  const profile = useOwnProfile();
  if (loading) return 'loading';
  if (!session) return 'signedOut';
  if (profile.isPending) return 'loading';
  if (profile.isError) return 'error';
  return profile.data.onboarding_done ? 'ready' : 'needsOnboarding';
}

/** Entry route: shows loading/error states, otherwise redirects to the allowed area. */
export function AuthGate() {
  const status = useAuthStatus();
  // Owned here, not in ProfileError: a fresh observer would refetch the errored query on mount
  // and flip between loading and error forever.
  const profile = useOwnProfile();
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  if (status === 'needsOnboarding') return <Redirect href="/onboarding" />;
  if (status === 'ready') return <Redirect href="/discover" />;
  return status === 'error' ? (
    <ProfileError onRetry={() => void profile.refetch()} retrying={profile.isFetching} />
  ) : (
    <Loading />
  );
}

function Loading() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      <ActivityIndicator color={colors.primary} accessibilityLabel={t('auth.guard.loading')} />
    </View>
  );
}

function ProfileError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  return (
    <View
      style={[
        styles.center,
        { backgroundColor: colors.background, padding: spacing.lg, gap: spacing.md },
      ]}
    >
      <Text accessibilityRole="alert">{t('auth.guard.profileError')}</Text>
      <Button label={t('auth.guard.retry')} onPress={onRetry} loading={retrying} />
      <SignOutButton />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'stretch' },
});
