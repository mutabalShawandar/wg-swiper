import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, TextField } from '@/ui';
import { AuthScreenLayout, FormError, FormNotice } from './components';
import { usePasswordReset } from './hooks';
import { fieldErrors, resetSchema } from './schemas';

export function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const reset = usePasswordReset();
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = () => {
    const parsed = resetSchema.safeParse({ email });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    reset.mutate(parsed.data);
  };

  return (
    <AuthScreenLayout title={t('auth.reset.title')} subtitle={t('auth.reset.subtitle')}>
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
      <FormError error={reset.error} />
      {/* Same message whether or not the account exists (no account enumeration). */}
      {reset.isSuccess ? <FormNotice>{t('auth.reset.sent')}</FormNotice> : null}
      <Button label={t('auth.reset.submit')} onPress={submit} loading={reset.isPending} />
      <Button
        variant="secondary"
        label={t('auth.reset.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))}
      />
    </AuthScreenLayout>
  );
}
