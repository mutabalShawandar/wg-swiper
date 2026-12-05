import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Text, useTheme } from '@/ui';

function Centered({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return <View style={[styles.center, { padding: spacing.lg, gap: spacing.md }]}>{children}</View>;
}

export function MatchesLoading() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Centered>
      <ActivityIndicator color={colors.primary} accessibilityLabel={t('matches.loading')} />
      <Text color="textMuted" accessibilityLiveRegion="polite">
        {t('matches.loading')}
      </Text>
    </Centered>
  );
}

export function MatchesError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Centered>
      <Text variant="subtitle" accessibilityRole="alert" style={styles.text}>
        {t('matches.error.title')}
      </Text>
      <Button label={t('matches.error.retry')} onPress={onRetry} />
    </Centered>
  );
}

export function MatchesEmpty() {
  const { t } = useTranslation();
  return (
    <Centered>
      <Text variant="title" accessibilityRole="header" style={styles.text}>
        {t('matches.empty.title')}
      </Text>
      <Text color="textMuted" style={styles.text}>
        {t('matches.empty.body')}
      </Text>
    </Centered>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { textAlign: 'center' },
});
