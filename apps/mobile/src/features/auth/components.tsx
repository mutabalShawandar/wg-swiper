import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Text, useTheme } from '@/ui';
import { AuthCancelledError, authErrorKey } from './errors';

export function AuthScreenLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { colors, spacing } = useTheme();
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ gap: spacing.xs, marginBottom: spacing.sm }}>
            <Text variant="title" accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? <Text color="textMuted">{subtitle}</Text> : null}
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Translated, announced error for a failed auth request. Cancelling a sheet is not an error. */
export function FormError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!error || error instanceof AuthCancelledError) return null;
  return (
    <Text color="primary" accessibilityRole="alert" accessibilityLiveRegion="polite">
      {t(authErrorKey(error))}
    </Text>
  );
}

/** Neutral success/info message (e.g. "check your email"). */
export function FormNotice({ children }: { children: string }) {
  const { colors, spacing, radii } = useTheme();
  return (
    <View
      style={{ backgroundColor: colors.surface, padding: spacing.md, borderRadius: radii.md }}
      accessibilityLiveRegion="polite"
    >
      <Text>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
