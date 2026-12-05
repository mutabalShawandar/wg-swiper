import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Text, useTheme } from '@/ui';
import { AuthScreenLayout, FormError } from './components';
import { Loading } from './guard';
import { useConsentStatus, useRecordConsent } from './hooks';
import { SignOutButton } from './SignOutButton';

const CONSENTS = ['confirmAdult', 'acceptTerms', 'acceptPrivacy'] as const;
type Consent = (typeof CONSENTS)[number];

/**
 * Reached by the session guard whenever `get_consent_status()` reports any kind still needs
 * consent (issue #22): first sign-up once a session exists, or a re-consent after the terms/
 * privacy version changed. Recording consent here, not on the sign-up screen itself, is what
 * also covers the email-confirmation case (no session right after `signUp()`) and the version
 * bump for an already-onboarded user -- one screen, one code path, for every "needs consent"
 * reason. Blocks progress: the guard only leaves this route once the mutation below succeeds.
 */
export function ConsentScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const status = useConsentStatus();
  const recordConsent = useRecordConsent();
  const [consents, setConsents] = useState<Record<Consent, boolean>>({
    confirmAdult: false,
    acceptTerms: false,
    acceptPrivacy: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (status.isPending) return <Loading />;
  if (status.isError) {
    return <ConsentStatusError onRetry={() => void status.refetch()} retrying={status.isFetching} />;
  }

  const termsVersion = status.data.find((d) => d.kind === 'terms')?.current_version;
  const privacyVersion = status.data.find((d) => d.kind === 'privacy')?.current_version;
  // Never consented to anything yet (brand new account) vs. re-confirming after a version bump.
  const isFirstConsent = status.data.every((d) => d.consented_version == null);

  const submit = () => {
    const missing = CONSENTS.filter((c) => !consents[c]);
    if (missing.length > 0) {
      const keys: Record<Consent, string> = {
        confirmAdult: 'auth.validation.adultRequired',
        acceptTerms: 'auth.validation.termsRequired',
        acceptPrivacy: 'auth.validation.privacyRequired',
      };
      setErrors(Object.fromEntries(missing.map((c) => [c, keys[c]])));
      return;
    }
    if (termsVersion == null || privacyVersion == null) return;
    setErrors({});
    recordConsent.mutate({
      termsVersion,
      privacyVersion,
      method: isFirstConsent ? 'signup_checkbox' : 'reconsent_checkbox',
    });
  };

  return (
    <AuthScreenLayout
      title={t('auth.consent.title')}
      subtitle={isFirstConsent ? t('auth.consent.subtitleNew') : t('auth.consent.subtitleUpdate')}
    >
      {CONSENTS.map((c) => (
        <Checkbox
          key={c}
          testID={`consent-${c}`}
          label={t(`auth.signUp.${c}`)}
          checked={consents[c]}
          onChange={(checked) => setConsents((prev) => ({ ...prev, [c]: checked }))}
          error={errors[c] && t(errors[c])}
        />
      ))}
      <LegalLinks
        onViewTerms={() => router.push('/legal/terms')}
        onViewPrivacy={() => router.push('/legal/privacy')}
      />
      <FormError error={recordConsent.error} />
      <Button
        label={t('auth.consent.submit')}
        onPress={submit}
        loading={recordConsent.isPending}
      />
      <SignOutButton />
    </AuthScreenLayout>
  );
}

/** Shared by the sign-up screen and this one: opens the full draft terms/privacy text. */
export function LegalLinks({
  onViewTerms,
  onViewPrivacy,
}: {
  onViewTerms: () => void;
  onViewPrivacy: () => void;
}) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Button variant="secondary" label={t('auth.signUp.viewTerms')} onPress={onViewTerms} />
      <Button variant="secondary" label={t('auth.signUp.viewPrivacy')} onPress={onViewPrivacy} />
    </View>
  );
}

function ConsentStatusError({
  onRetry,
  retrying,
}: {
  onRetry: () => void;
  retrying: boolean;
}) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  return (
    <View
      style={[
        styles.center,
        { backgroundColor: colors.background, padding: spacing.lg, gap: spacing.md },
      ]}
    >
      <Text accessibilityRole="alert">{t('auth.consent.loadError')}</Text>
      <Button label={t('auth.guard.retry')} onPress={onRetry} loading={retrying} />
      <SignOutButton />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'stretch' },
});
