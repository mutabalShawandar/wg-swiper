import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Text, useTheme } from '@/ui';

function Centered({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return <View style={[styles.center, { padding: spacing.lg, gap: spacing.md }]}>{children}</View>;
}

export function ThreadLoading() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Centered>
      <ActivityIndicator color={colors.primary} accessibilityLabel={t('chat.loading')} />
      <Text color="textMuted" accessibilityLiveRegion="polite">
        {t('chat.loading')}
      </Text>
    </Centered>
  );
}

export function ThreadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Centered>
      <Text variant="subtitle" accessibilityRole="alert" style={styles.text}>
        {t('chat.error.title')}
      </Text>
      <Button label={t('chat.error.retry')} onPress={onRetry} />
    </Centered>
  );
}

export function ThreadEmpty() {
  const { t } = useTranslation();
  return (
    <Centered>
      <Text variant="title" accessibilityRole="header" style={styles.text}>
        {t('chat.empty.title')}
      </Text>
      <Text color="textMuted" style={styles.text}>
        {t('chat.empty.body')}
      </Text>
    </Centered>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { textAlign: 'center' },
});
