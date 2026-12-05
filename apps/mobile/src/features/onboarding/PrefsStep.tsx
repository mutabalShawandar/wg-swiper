import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text, TextField, useTheme } from '@/ui';
import { WgTypePicker } from '@/features/profile';
import type { OnboardingData } from './types';

type Props = {
  data: OnboardingData;
  onChange: (patch: Partial<OnboardingData>) => void;
  errors: Record<string, string>;
};

export function PrefsStep({ data, onChange, errors }: Props) {
  const { t } = useTranslation();
  const { spacing } = useTheme();

  return (
    <View style={{ gap: spacing.md }}>
      <Text color="textMuted">{t('onboarding.prefs.intro')}</Text>
      <TextField
        label={t('profile.seekerPrefs.city')}
        value={data.city}
        onChangeText={(v) => onChange({ city: v })}
        error={errors.city && t(errors.city)}
      />
      <TextField
        label={t('profile.seekerPrefs.budgetMax')}
        value={data.budgetMax}
        onChangeText={(v) => onChange({ budgetMax: v })}
        keyboardType="number-pad"
        error={errors.budgetMax && t(errors.budgetMax)}
      />
      <TextField
        label={t('profile.seekerPrefs.moveInFrom')}
        placeholder={t('profile.seekerPrefs.moveInFromPlaceholder')}
        value={data.moveInFrom}
        onChangeText={(v) => onChange({ moveInFrom: v })}
        maxLength={10}
        error={errors.moveInFrom && t(errors.moveInFrom)}
      />
      <View style={{ gap: spacing.xs }}>
        <Text variant="label">{t('profile.wgType.label')}</Text>
        <WgTypePicker selected={data.wgTypes} onChange={(wgTypes) => onChange({ wgTypes })} />
      </View>
    </View>
  );
}
