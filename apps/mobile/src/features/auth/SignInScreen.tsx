import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Text, TextField } from '@/ui';
import { AuthScreenLayout, FormError } from './components';
import { useSignIn } from './hooks';
import { fieldErrors, signInSchema } from './schemas';
import { SocialButtons } from './SocialButtons';

export function SignInScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const signIn = useSignIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = () => {
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    // On success the auth listener updates the session and the guard leaves this stack.
    signIn.mutate(parsed.data);
  };

  return (
    <AuthScreenLayout title={t('auth.signIn.title')} subtitle={t('auth.signIn.subtitle')}>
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
        autoComplete="current-password"
        textContentType="password"
        error={errors.password && t(errors.password)}
        onSubmitEditing={submit}
      />
      <FormError error={signIn.error} />
      <Button label={t('auth.signIn.submit')} onPress={submit} loading={signIn.isPending} />
      <Button
        variant="secondary"
        label={t('auth.signIn.forgot')}
        onPress={() => router.push('/forgot-password')}
      />
      <SocialButtons />
      <Text variant="caption" color="textMuted">
        {t('auth.social.consentNote')}
      </Text>
      <Button
        variant="secondary"
        label={t('auth.signIn.toSignUp')}
        onPress={() => router.push('/sign-up')}
      />
    </AuthScreenLayout>
  );
}
