import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, Text, TextField, useTheme } from '@/ui';
import type { Role } from '@/features/profile';
import type { OnboardingData } from './types';

type Props = {
  data: OnboardingData;
  onChange: (patch: Partial<OnboardingData>) => void;
  errors: Record<string, string>;
};

const ROLES: Role[] = ['seeker', 'host'];

export function BasicsStep({ data, onChange, errors }: Props) {
  const { t } = useTranslation();
  const { spacing } = useTheme();

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <Text variant="label">{t('onboarding.basics.role')}</Text>
        <View style={[styles.row, { gap: spacing.sm }]}>
          {ROLES.map((role) => (
            <Chip
              key={role}
              testID={`role-${role}`}
              label={t(`onboarding.basics.roleOption.${role}`)}
              selected={data.role === role}
              onPress={() => onChange({ role })}
            />
          ))}
        </View>
        {errors.role ? (
          <Text color="primary" accessibilityRole="alert">
            {t(errors.role)}
          </Text>
        ) : null}
      </View>
      <TextField
        label={t('onboarding.basics.displayName')}
        value={data.displayName}
        onChangeText={(v) => onChange({ displayName: v })}
        maxLength={50}
        autoComplete="name"
        error={errors.displayName && t(errors.displayName)}
      />
      <TextField
        label={t('onboarding.basics.birthdate')}
        placeholder={t('onboarding.basics.birthdatePlaceholder')}
        value={data.birthdate}
        onChangeText={(v) => onChange({ birthdate: v })}
        keyboardType="number-pad"
        maxLength={10}
        error={errors.birthdate && t(errors.birthdate)}
      />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row' } });
