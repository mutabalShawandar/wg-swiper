import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, TextField } from '@/ui';
import { AuthScreenLayout, FormError } from './components';
import { useUpdatePassword } from './hooks';
import { fieldErrors, newPasswordSchema } from './schemas';

/**
 * Reached from `AuthCallbackScreen` after a password-reset link exchanges into a recovery
 * session (issue #23). Same password rule as sign-up (`newPasswordSchema`, see schemas.ts).
 */
export function NewPasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const updatePassword = useUpdatePassword();
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = () => {
    const parsed = newPasswordSchema.safeParse({ password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    updatePassword.mutate(parsed.data, {
      // The recovery session is now a normal one; the guard decides where to go from here
      // (consent/onboarding/app), same as any other freshly-authenticated session.
      onSuccess: () => router.replace('/'),
    });
  };

  return (
    <AuthScreenLayout title={t('auth.newPassword.title')} subtitle={t('auth.newPassword.subtitle')}>
      <TextField
        label={t('auth.newPassword.field')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        error={errors.password && t(errors.password)}
      />
      <FormError error={updatePassword.error} />
      <Button
        label={t('auth.newPassword.submit')}
        onPress={submit}
        loading={updatePassword.isPending}
      />
    </AuthScreenLayout>
  );
}
