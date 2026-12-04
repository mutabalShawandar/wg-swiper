import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Text, useTheme } from '@/ui';

function Centered({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return <View style={[styles.center, { padding: spacing.lg, gap: spacing.md }]}>{children}</View>;
}

export function DiscoverLoading() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Centered>
      <ActivityIndicator color={colors.primary} accessibilityLabel={t('discover.loading')} />
      <Text color="textMuted" accessibilityLiveRegion="polite">
        {t('discover.loading')}
      </Text>
    </Centered>
  );
}

export function DiscoverError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Centered>
      <Text variant="subtitle" accessibilityRole="alert" style={styles.text}>
        {t('discover.error.title')}
      </Text>
      <Button label={t('discover.error.retry')} onPress={onRetry} />
    </Centered>
  );
}

export function DiscoverEmpty({ onRestart }: { onRestart?: () => void }) {
  const { t } = useTranslation();
  return (
    <Centered>
      <Text variant="title" accessibilityRole="header" style={styles.text}>
        {t('discover.empty.title')}
      </Text>
      <Text color="textMuted" style={styles.text}>
        {t('discover.empty.body')}
      </Text>
      {onRestart ? (
        <Button variant="secondary" label={t('discover.empty.restart')} onPress={onRestart} />
      ) : null}
    </Centered>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { textAlign: 'center' },
});
