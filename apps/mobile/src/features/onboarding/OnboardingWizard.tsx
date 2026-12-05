import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button, Text, useTheme } from '@/ui';
import { SignOutButton } from '@/features/auth';
import { basicsSchema, fieldErrors, seekerPrefsSchema } from '@/features/profile';
import { BasicsStep } from './BasicsStep';
import { PrefsStep } from './PrefsStep';
import { TagsStep } from './TagsStep';
import { PhotosStep } from './PhotosStep';
import { useFinishOnboarding, useSaveBasics } from './hooks';
import { initialOnboardingData, stepsFor, type OnboardingData } from './types';

export function OnboardingWizard() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [data, setData] = useState<OnboardingData>(initialOnboardingData);
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saveBasics = useSaveBasics();
  const finish = useFinishOnboarding();

  const steps = useMemo(() => stepsFor(data.role), [data.role]);
  const step = steps[stepIndex] ?? 'basics';
  const isLast = stepIndex === steps.length - 1;

  const patch = (p: Partial<OnboardingData>) => setData((prev) => ({ ...prev, ...p }));

  const goBack = () => {
    finish.reset();
    setErrors({});
    setStepIndex((i) => Math.max(0, i - 1));
  };

  const goNext = () => {
    setErrors({});
    if (step === 'basics') {
      if (!data.role) {
        setErrors({ role: 'onboarding.validation.roleRequired' });
        return;
      }
      const parsed = basicsSchema.safeParse({
        displayName: data.displayName,
        birthdate: data.birthdate,
        role: data.role,
      });
      if (!parsed.success) {
        setErrors(fieldErrors(parsed.error));
        return;
      }
      saveBasics.mutate(
        {
          displayName: parsed.data.displayName,
          birthdate: parsed.data.birthdate,
          role: parsed.data.role,
        },
        { onSuccess: () => setStepIndex((i) => i + 1) },
      );
      return;
    }
    if (step === 'prefs') {
      const parsed = seekerPrefsSchema.safeParse({
        city: data.city,
        budgetMax: data.budgetMax,
        preferredWgTypes: data.wgTypes,
        moveInFrom: data.moveInFrom,
      });
      if (!parsed.success) {
        setErrors(fieldErrors(parsed.error));
        return;
      }
      setStepIndex((i) => i + 1);
      return;
    }
    setStepIndex((i) => Math.min(steps.length - 1, i + 1));
  };

  const handleFinish = () => {
    if (!data.role) return;
    finish.mutate({
      role: data.role,
      seekerPrefs:
        data.role === 'seeker'
          ? {
              city: data.city.trim(),
              budgetMax: Number(data.budgetMax),
              preferredWgTypes: data.wgTypes,
              moveInFrom: data.moveInFrom === '' ? null : data.moveInFrom,
            }
          : null,
      tagSlugs: data.tagSlugs,
    });
    // On success the guard (reading `onboarding_done`) redirects away from this screen.
  };

  let stepContent;
  if (step === 'basics') stepContent = <BasicsStep data={data} onChange={patch} errors={errors} />;
  else if (step === 'prefs')
    stepContent = <PrefsStep data={data} onChange={patch} errors={errors} />;
  else if (step === 'tags') stepContent = <TagsStep data={data} onChange={patch} />;
  else stepContent = <PhotosStep />;

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        <View style={{ gap: spacing.xs }}>
          <Text variant="caption" color="textMuted">
            {t('onboarding.progress', { current: stepIndex + 1, total: steps.length })}
          </Text>
          <Text variant="title" accessibilityRole="header">
            {t(`onboarding.step.${step}.title`)}
          </Text>
        </View>

        {stepContent}

        {saveBasics.isError ? (
          <Text color="primary" accessibilityRole="alert">
            {t('onboarding.saveError')}
          </Text>
        ) : null}
        {finish.isError ? (
          <Text color="primary" accessibilityRole="alert">
            {t('onboarding.finishError')}
          </Text>
        ) : null}

        <View style={[styles.row, { gap: spacing.sm }]}>
          {stepIndex > 0 ? (
            <Button variant="secondary" label={t('onboarding.back')} onPress={goBack} />
          ) : null}
          {isLast ? (
            <Button
              label={t('onboarding.finish')}
              loading={finish.isPending}
              onPress={handleFinish}
            />
          ) : (
            <Button label={t('onboarding.next')} loading={saveBasics.isPending} onPress={goNext} />
          )}
        </View>

        <SignOutButton />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row' },
});
