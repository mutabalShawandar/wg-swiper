import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, TextField } from '@/ui';
import { AuthScreenLayout, FormError, FormNotice } from './components';
import { LegalLinks } from './ConsentScreen';
import { useSignUp } from './hooks';
import { fieldErrors, signUpSchema } from './schemas';
import { SocialButtons } from './SocialButtons';

const CONSENTS = ['confirmAdult', 'acceptTerms', 'acceptPrivacy'] as const;
type Consent = (typeof CONSENTS)[number];

export function SignUpScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const signUp = useSignUp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Unchecked by default: consent must be an explicit action (GDPR).
  const [consents, setConsents] = useState<Record<Consent, boolean>>({
    confirmAdult: false,
    acceptTerms: false,
    acceptPrivacy: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const consentErrors = () => {
    const missing = CONSENTS.filter((c) => !consents[c]);
    const out: Record<string, string> = {};
    const keys: Record<Consent, string> = {
      confirmAdult: 'auth.validation.adultRequired',
      acceptTerms: 'auth.validation.termsRequired',
      acceptPrivacy: 'auth.validation.privacyRequired',
    };
    for (const c of missing) out[c] = keys[c];
    return out;
  };

  const submit = () => {
    const parsed = signUpSchema.safeParse({ email, password, ...consents });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    signUp.mutate(parsed.data);
  };

  // Social sign-up needs the same consents as email sign-up.
  const canStartSocial = () => {
    const missing = consentErrors();
    setErrors(missing);
    return Object.keys(missing).length === 0;
  };

  return (
    <AuthScreenLayout title={t('auth.signUp.title')} subtitle={t('auth.signUp.subtitle')}>
      <FormNotice>{t('auth.signUp.adultNotice')}</FormNotice>
      <TextField
        label={t('auth.fields.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        error={errors.email && t(errors.email)}
      />
      <TextField
        label={t('auth.fields.password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        error={errors.password && t(errors.password)}
      />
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
      {/* Consent itself is only recorded (record_consent RPC) on the guarded /consent screen,
          not here: that also covers the email-confirmation case (no session yet right after
          signUp()) and keeps one code path for first consent and re-consent. See ConsentScreen
          and docs/api.md "Consent (#22)". */}
      <FormError error={signUp.error} />
      {signUp.data?.needsConfirmation ? (
        <FormNotice>{t('auth.signUp.checkEmail')}</FormNotice>
      ) : null}
      <Button label={t('auth.signUp.submit')} onPress={submit} loading={signUp.isPending} />
      <SocialButtons canStart={canStartSocial} />
      <Button
        variant="secondary"
        label={t('auth.signUp.toSignIn')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))}
      />
    </AuthScreenLayout>
  );
}
