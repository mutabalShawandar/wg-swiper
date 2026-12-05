import { screen, userEvent, waitFor } from '@testing-library/react-native';
import i18n from '@/i18n';
import { AuthCallbackScreen } from '@/features/auth';
import { resolveAuthCallback } from '@/features/auth/callback';
import { renderWithProviders } from './setup/renderWithProviders';
import { resetSupabaseMock, supabase } from './setup/supabaseMock';

let mockParams: Record<string, string | string[]> = {};
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

const authError = (code: string) => Object.assign(new Error(code), { code, status: 400 });

beforeEach(async () => {
  resetSupabaseMock();
  jest.clearAllMocks();
  mockParams = {};
  await i18n.changeLanguage('en');
});

describe('resolveAuthCallback', () => {
  test('a recovery link exchanges the code and reports recovery from the SDK, not the URL', async () => {
    supabase.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: {}, user: {}, redirectType: 'recovery' },
      error: null,
    } as never);
    // A forged `type` param must have no effect: only the SDK's own `redirectType` decides.
    const outcome = await resolveAuthCallback({ code: 'one-time', type: 'not-a-real-param' });
    expect(outcome).toEqual({ kind: 'recovery' });
    expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledWith('one-time');
  });

  test('an email-confirmation or magic-link code reports signedIn', async () => {
    supabase.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: {}, user: {}, redirectType: null },
      error: null,
    } as never);
    expect(await resolveAuthCallback({ code: 'one-time' })).toEqual({ kind: 'signedIn' });
  });

  test('an expired link reported via URL error params never attempts an exchange', async () => {
    const outcome = await resolveAuthCallback({
      error: 'access_denied',
      error_code: 'otp_expired',
      error_description: 'Email link is invalid or has expired',
    });
    expect(outcome).toEqual({ kind: 'error', errorKey: 'auth.callback.errors.expired' });
    expect(supabase.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  test('a revoked link (access_denied, no otp_expired code) is reported as invalid', async () => {
    const outcome = await resolveAuthCallback({ error: 'access_denied' });
    expect(outcome).toEqual({ kind: 'error', errorKey: 'auth.callback.errors.invalidLink' });
  });

  test('a failed exchange with no existing session is reported as an invalid-link error', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    supabase.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null, user: null, redirectType: null },
      error: authError('bad_code_verifier'),
    } as never);
    const outcome = await resolveAuthCallback({ code: 'reused' });
    expect(outcome).toEqual({ kind: 'error', errorKey: 'auth.callback.errors.invalidLink' });
  });

  test('a failed exchange with an existing session is treated as a benign double delivery', async () => {
    supabase.auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'x' } },
      error: null,
    } as never);
    supabase.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null, user: null, redirectType: null },
      error: authError('bad_code_verifier'),
    } as never);
    const outcome = await resolveAuthCallback({ code: 'already-used-by-social.ts' });
    expect(outcome).toEqual({ kind: 'noop' });
  });

  test('no recognised params just bounces home, nothing is exchanged', async () => {
    expect(await resolveAuthCallback({})).toEqual({ kind: 'noop' });
    expect(supabase.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  test('an array-valued param uses only the first value', async () => {
    supabase.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: {}, user: {}, redirectType: null },
      error: null,
    } as never);
    await resolveAuthCallback({ code: ['one-time', 'ignored'] });
    expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledWith('one-time');
  });
});

describe('AuthCallbackScreen', () => {
  test('a recovery link routes to the new-password screen', async () => {
    mockParams = { code: 'one-time' };
    supabase.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: {}, user: {}, redirectType: 'recovery' },
      error: null,
    } as never);
    await renderWithProviders(<AuthCallbackScreen />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/auth/new-password'));
  });

  test('a confirmation link routes home so the guard can take over', async () => {
    mockParams = { code: 'one-time' };
    supabase.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: {}, user: {}, redirectType: null },
      error: null,
    } as never);
    await renderWithProviders(<AuthCallbackScreen />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
  });

  test('an expired link shows a translated error and a way back, never a silent failure', async () => {
    mockParams = { error: 'access_denied', error_code: 'otp_expired' };
    await renderWithProviders(<AuthCallbackScreen />);
    expect(
      await screen.findByText('This link has expired. Please request a new one.'),
    ).toBeTruthy();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/sign-in');
  });
});
