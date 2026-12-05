import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text, useTheme } from '@/ui';
import { PhotoManager } from '@/features/profile';

/** Photos save themselves as the user picks them (no onboarding gate on `profile_photos`). */
export function PhotosStep() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <Text color="textMuted">{t('onboarding.photos.intro')}</Text>
      <PhotoManager />
    </View>
  );
}
