import { useTranslation } from 'react-i18next';
import { AuthScreenLayout } from './components';
import { SignOutButton } from './SignOutButton';

/** Placeholder for signed-in users with `onboarding_done = false`; P3 replaces this route. */
export function OnboardingPendingScreen() {
  const { t } = useTranslation();
  return (
    <AuthScreenLayout title={t('auth.onboarding.title')} subtitle={t('auth.onboarding.body')}>
      <SignOutButton />
    </AuthScreenLayout>
  );
}
