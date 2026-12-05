import { screen, userEvent } from '@testing-library/react-native';
import i18n from '@/i18n';
import { ConsentScreen, TermsScreen, PrivacyScreen } from '@/features/auth';
import { useSessionStore } from '@/features/auth/sessionStore';
import { renderWithProviders } from './setup/renderWithProviders';
import {
  fakeSession,
  resetSupabaseMock,
  setConsentStatus,
  setRpcResult,
  supabase,
} from './setup/supabaseMock';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => mockRouter,
}));

beforeEach(async () => {
  resetSupabaseMock();
  jest.clearAllMocks();
  useSessionStore.setState({ session: fakeSession(), initializing: false });
  await i18n.changeLanguage('en');
});

describe('consent screen', () => {
  test('first-time consent: shows the new-account copy and records all three documents', async () => {
    setConsentStatus([
      { kind: 'terms', consentedVersion: null },
      { kind: 'privacy', consentedVersion: null },
      { kind: 'age_18_plus', consentedVersion: null },
    ]);
    const user = userEvent.setup();
    await renderWithProviders(<ConsentScreen />);
    expect(
      await screen.findByText('Before you continue, please confirm the following once more.'),
    ).toBeTruthy();

    await user.press(screen.getByRole('button', { name: 'Confirm and continue' }));
    expect(screen.getByText('You must be at least 18 years old.')).toBeTruthy();
    expect(screen.getByText('Please accept the terms of use.')).toBeTruthy();
    expect(screen.getByText('Please confirm the privacy policy.')).toBeTruthy();
    expect(supabase.rpc).not.toHaveBeenCalledWith('record_consent', expect.anything());

    for (const box of screen.getAllByRole('checkbox')) await user.press(box);
    await user.press(screen.getByRole('button', { name: 'Confirm and continue' }));
    expect(supabase.rpc).toHaveBeenCalledWith('record_consent', {
      p_terms_version: 1,
      p_privacy_version: 1,
      p_method: 'signup_checkbox',
    });
  });

  test('version bump: shows the updated-document copy and re-consents with the new version', async () => {
    setConsentStatus([
      { kind: 'terms', currentVersion: 2, consentedVersion: 1 },
      { kind: 'privacy', consentedVersion: 1 },
      { kind: 'age_18_plus', consentedVersion: 1 },
    ]);
    const user = userEvent.setup();
    await renderWithProviders(<ConsentScreen />);
    expect(
      await screen.findByText(
        "We've updated our terms of use and/or privacy policy. Please confirm them again to keep using WG Swiper.",
      ),
    ).toBeTruthy();

    for (const box of screen.getAllByRole('checkbox')) await user.press(box);
    await user.press(screen.getByRole('button', { name: 'Confirm and continue' }));
    expect(supabase.rpc).toHaveBeenCalledWith('record_consent', {
      p_terms_version: 2,
      p_privacy_version: 1,
      p_method: 'reconsent_checkbox',
    });
  });

  test('shows a translated error when the version went stale between loading and submitting', async () => {
    setConsentStatus([
      { kind: 'terms', consentedVersion: null },
      { kind: 'privacy', consentedVersion: null },
      { kind: 'age_18_plus', consentedVersion: null },
    ]);
    setRpcResult('record_consent', {
      data: null,
      error: Object.assign(new Error('terms version is out of date'), { code: 'P0004' }),
    });
    const user = userEvent.setup();
    await renderWithProviders(<ConsentScreen />);
    await screen.findByRole('button', { name: 'Confirm and continue' });
    for (const box of screen.getAllByRole('checkbox')) await user.press(box);
    await user.press(screen.getByRole('button', { name: 'Confirm and continue' }));
    expect(await screen.findByText('The documents were just updated. Please try again.')).toBeTruthy();
  });

  test('links to the full terms and privacy text', async () => {
    setConsentStatus([
      { kind: 'terms', consentedVersion: null },
      { kind: 'privacy', consentedVersion: null },
      { kind: 'age_18_plus', consentedVersion: null },
    ]);
    const user = userEvent.setup();
    await renderWithProviders(<ConsentScreen />);
    await user.press(await screen.findByRole('button', { name: 'Read the terms of use' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/legal/terms');
    await user.press(screen.getByRole('button', { name: 'Read the privacy policy' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/legal/privacy');
  });

  test('shows a load error with retry when the status cannot be fetched', async () => {
    setRpcResult('get_consent_status', { data: null, error: new Error('boom') });
    await renderWithProviders(<ConsentScreen />);
    expect(await screen.findByText('Your consent status could not be loaded.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('legal document screens', () => {
  test('terms screen shows the draft notice and its sections', async () => {
    await renderWithProviders(<TermsScreen />);
    expect(screen.getByText('Terms of Use (draft)')).toBeTruthy();
    expect(screen.getByText('Draft – not yet legally reviewed')).toBeTruthy();
    expect(screen.getByText('Age requirement')).toBeTruthy();
    expect(screen.getByText('Contact')).toBeTruthy();
  });

  test('privacy screen shows the draft notice and its sections', async () => {
    await renderWithProviders(<PrivacyScreen />);
    expect(screen.getByText('Privacy Policy (draft)')).toBeTruthy();
    expect(screen.getByText('Data we collect')).toBeTruthy();
    expect(screen.getByText('Retention period')).toBeTruthy();
    expect(screen.getByText('Your rights')).toBeTruthy();
  });
});
