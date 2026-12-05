import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text, useTheme } from '@/ui';
import { TagPicker } from '@/features/profile';
import type { OnboardingData } from './types';

type Props = {
  data: OnboardingData;
  onChange: (patch: Partial<OnboardingData>) => void;
};

export function TagsStep({ data, onChange }: Props) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <Text color="textMuted">{t('onboarding.tags.intro')}</Text>
      <TagPicker selected={data.tagSlugs} onChange={(tagSlugs) => onChange({ tagSlugs })} />
    </View>
  );
}
