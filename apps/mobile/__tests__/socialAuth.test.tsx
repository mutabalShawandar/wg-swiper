import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as WebBrowser from 'expo-web-browser';
import { screen, userEvent } from '@testing-library/react-native';
import i18n from '@/i18n';
import { SignInScreen } from '@/features/auth';
import { signInWithProvider, visibleSocialProviders } from '@/features/auth/social';
import { AuthCancelledError } from '@/features/auth/errors';
import { renderWithProviders } from './setup/renderWithProviders';
import { resetSupabaseMock, supabase } from './setup/supabaseMock';

// Native flows cannot run in Jest; these tests cover only the JS glue around them.
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('expo-apple-authentication', () => ({
  isAvailableAsync: jest.fn(async () => true),
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock('expo-crypto', () => ({
  getRandomBytes: (n: number) => new Uint8Array(n).fill(7),
  digestStringAsync: jest.fn(async (_alg: string, s: string) => `sha256(${s})`),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));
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

test('Apple is always offered when any other provider is', () => {
  expect(visibleSocialProviders(['google'])).toEqual(['apple', 'google']);
  expect(visibleSocialProviders(['apple', 'google'])).toEqual(['apple', 'google']);
  expect(visibleSocialProviders([])).toEqual([]);
});

test('a provider that is not configured shows a friendly message and starts no flow', async () => {
  mockSettings({ email: true, google: false, apple: false });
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

test('native Apple sign-in sends the hashed nonce to Apple and the raw nonce to Supabase', async () => {
  const os = Platform.OS;
  Platform.OS = 'ios';
  mockSettings({ apple: true });
  jest.mocked(AppleAuthentication.signInAsync).mockResolvedValue({
    identityToken: 'apple-id-token',
  } as never);
  try {
    await signInWithProvider('apple');
  } finally {
    Platform.OS = os;
  }
  const appleArgs = jest.mocked(AppleAuthentication.signInAsync).mock.calls[0]![0]!;
  const raw = '07'.repeat(32);
  expect(appleArgs.nonce).toBe(`sha256(${raw})`);
  expect(appleArgs.requestedScopes).toEqual([AppleAuthentication.AppleAuthenticationScope.EMAIL]);
  expect(supabase.auth.signInWithIdToken).toHaveBeenCalledWith({
    provider: 'apple',
    token: 'apple-id-token',
    nonce: raw,
  });
});
