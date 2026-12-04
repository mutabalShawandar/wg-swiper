import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Text, useTheme } from '@/ui';
import { useSignOut } from './hooks';

export function SignOutButton() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const signOut = useSignOut();
  return (
    <View style={{ gap: spacing.sm }}>
      <Button
        variant="secondary"
        icon="log-out-outline"
        label={t('auth.signOut.action')}
        onPress={() => signOut.mutate()}
        loading={signOut.isPending}
      />
      {signOut.isError ? (
        <Text color="primary" accessibilityRole="alert">
          {t('auth.signOut.error')}
        </Text>
      ) : null}
    </View>
  );
}
