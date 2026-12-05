// Public surface of the auth feature. Other features import only from here.
export { AuthProvider } from './AuthProvider';
export { AuthGate, useAuthStatus, type AuthStatus } from './guard';
export { useSession } from './sessionStore';
export {
  useOwnProfile,
  ownProfileQueryKey,
  useSignOut,
  useConsentStatus,
  consentStatusQueryKey,
} from './hooks';
export { SignOutButton } from './SignOutButton';
export { SignInScreen } from './SignInScreen';
export { SignUpScreen } from './SignUpScreen';
export { ForgotPasswordScreen } from './ForgotPasswordScreen';
export { OnboardingPendingScreen } from './OnboardingPendingScreen';
export { ConsentScreen } from './ConsentScreen';
export { TermsScreen, PrivacyScreen } from './LegalDocumentScreen';
export { AuthCallbackScreen } from './AuthCallbackScreen';
export { NewPasswordScreen } from './NewPasswordScreen';
