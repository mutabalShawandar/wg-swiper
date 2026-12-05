import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Text, useTheme } from '@/ui';
import { resolveAuthCallback } from './callback';

/**
 * Target of the `wgswiper://auth/callback` deep link: password-reset links, email-confirmation
 * links, and (sometimes, depending on platform) the same OAuth redirect `social.ts` already
 * handled. All the routing logic -- recovery vs. confirmation vs. invalid/expired -- lives in
 * the pure, unit-tested `resolveAuthCallback`; this component only turns its outcome into
 * navigation or an error screen. Never leaves the user on a blank/stuck screen: every outcome
 * either navigates away or shows a translated error with a way forward.
 */
export function AuthCallbackScreen() {
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // StrictMode/fast-refresh can mount this twice; the PKCE code is single-use, so only resolve
  // it once per mount.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void resolveAuthCallback(params).then((outcome) => {
      if (outcome.kind === 'recovery') router.replace('/auth/new-password');
      else if (outcome.kind === 'error') setErrorKey(outcome.errorKey);
      else router.replace('/');
    });
    // Params come from the URL this screen was opened with; they never change afterward.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (errorKey) {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background, padding: spacing.lg, gap: spacing.md },
        ]}
      >
        <Text accessibilityRole="alert">{t(errorKey)}</Text>
        <Button
          label={t('auth.callback.backToSignIn')}
          onPress={() => router.replace('/sign-in')}
        />
      </View>
    );
  }

  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      <ActivityIndicator color={colors.primary} accessibilityLabel={t('auth.callback.loading')} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
