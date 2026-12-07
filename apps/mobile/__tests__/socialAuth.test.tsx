import * as WebBrowser from 'expo-web-browser';
import { screen, userEvent } from '@testing-library/react-native';
import i18n from '@/i18n';
import { SignInScreen } from '@/features/auth';
import { signInWithProvider } from '@/features/auth/social';
import { AuthCancelledError } from '@/features/auth/errors';
import { renderWithProviders } from './setup/renderWithProviders';
import { resetSupabaseMock, supabase } from './setup/supabaseMock';

// Native flows cannot run in Jest; these tests cover only the JS glue around them.
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));

function mockSettings(external: Record<string, boolean>) {
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ external }) })) as never;
}

beforeEach(async () => {
  resetSupabaseMock();
  jest.clearAllMocks();
  await i18n.changeLanguage('en');
});

test('a provider that is not configured shows a friendly message and starts no flow', async () => {
  mockSettings({ email: true, google: false });
  await renderWithProviders(<SignInScreen />);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Continue with Google' }));
  expect(await screen.findByText(/This sign-in method is not set up yet/)).toBeTruthy();
  expect(supabase.auth.signInWithOAuth).not.toHaveBeenCalled();
  expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
});

test('Google uses the browser OAuth flow with PKCE and exchanges the returned code', async () => {
  mockSettings({ google: true });
  jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue({
    type: 'success',
    url: 'wgswiper://auth/callback?code=one-time-code',
  });
  await signInWithProvider('google');
  expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({
    provider: 'google',
    options: { redirectTo: expect.stringContaining('auth/callback'), skipBrowserRedirect: true },
  });
  expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledWith('one-time-code');
});

test('closing the browser counts as cancelled, not as an error', async () => {
  mockSettings({ google: true });
  jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue({ type: 'cancel' } as never);
  await expect(signInWithProvider('google')).rejects.toBeInstanceOf(AuthCancelledError);
  expect(supabase.auth.exchangeCodeForSession).not.toHaveBeenCalled();
});
