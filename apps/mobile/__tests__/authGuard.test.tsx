import { Stack } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { userEvent } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';
import RootLayout from '../app/_layout';
import Index from '../app/index';
import i18n from '@/i18n';
import { queryClient } from '@/lib/queryClient';
import { useSessionStore } from '@/features/auth/sessionStore';
import { SignOutButton } from '@/features/auth';
import {
  emitAuth,
  fakeSession,
  resetSupabaseMock,
  setConsentStatus,
  setProfile,
  supabase,
} from './setup/supabaseMock';

const StackLayout = () => <Stack screenOptions={{ headerShown: false }} />;

function routes() {
  return {
    _layout: RootLayout,
    index: Index,
    '(auth)/_layout': StackLayout,
    '(auth)/sign-in': () => <Text>SIGN_IN_SCREEN</Text>,
    consent: () => <Text>CONSENT_SCREEN</Text>,
    onboarding: () => <Text>ONBOARDING_SCREEN</Text>,
    '(tabs)/_layout': StackLayout,
    '(tabs)/discover': () => (
      <>
        <Text>DISCOVER_SCREEN</Text>
        <SignOutButton />
      </>
    ),
    'auth/callback': () => null,
  };
}

beforeEach(async () => {
  resetSupabaseMock();
  queryClient.clear();
  // The app client retries once with backoff; tests want the error state immediately.
  queryClient.setDefaultOptions({ queries: { retry: false } });
  useSessionStore.setState({ session: null, initializing: true });
  await i18n.changeLanguage('en');
});

test('signed out users land in the auth stack', async () => {
  const router = await renderRouter(routes());
  expect(await screen.findByText('SIGN_IN_SCREEN')).toBeTruthy();
  expect(router.getPathname()).toBe('/sign-in');
});

test('signed in but not onboarded users land on the onboarding placeholder', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: fakeSession() }, error: null });
  setProfile({ onboarding_done: false });
  const router = await renderRouter(routes());
  expect(await screen.findByText('ONBOARDING_SCREEN')).toBeTruthy();
  expect(router.getPathname()).toBe('/onboarding');
});

test('signed in users who never consented land on the consent screen before onboarding', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: fakeSession() }, error: null });
  setProfile({ onboarding_done: false });
  setConsentStatus([
    { kind: 'terms', consentedVersion: null },
    { kind: 'privacy', consentedVersion: null },
    { kind: 'age_18_plus', consentedVersion: null },
  ]);
  const router = await renderRouter(routes());
  expect(await screen.findByText('CONSENT_SCREEN')).toBeTruthy();
  expect(router.getPathname()).toBe('/consent');
});

test('an already-onboarded user is sent back to consent once a document version changes', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: fakeSession() }, error: null });
  setProfile({ onboarding_done: true });
  setConsentStatus([
    { kind: 'terms', currentVersion: 2, consentedVersion: 1 },
    { kind: 'privacy', consentedVersion: 1 },
    { kind: 'age_18_plus', consentedVersion: 1 },
  ]);
  const router = await renderRouter(routes());
  expect(await screen.findByText('CONSENT_SCREEN')).toBeTruthy();
  expect(router.getPathname()).toBe('/consent');
});

test('onboarded users land in the tabs', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: fakeSession() }, error: null });
  setProfile({ onboarding_done: true });
  const router = await renderRouter(routes());
  expect(await screen.findByText('DISCOVER_SCREEN')).toBeTruthy();
  expect(router.getPathname()).toBe('/discover');
});

test('a deep link into the tabs is refused while signed out', async () => {
  await renderRouter(routes(), { initialUrl: '/discover' });
  expect(await screen.findByText('SIGN_IN_SCREEN')).toBeTruthy();
  expect(screen.queryByText('DISCOVER_SCREEN')).toBeNull();
});

test('signing in and out moves between the auth stack and the tabs', async () => {
  setProfile({ onboarding_done: true });
  await renderRouter(routes());
  await screen.findByText('SIGN_IN_SCREEN');

  await act(async () => emitAuth('SIGNED_IN', fakeSession()));
  expect(await screen.findByText('DISCOVER_SCREEN')).toBeTruthy();

  supabase.auth.signOut.mockImplementation(async () => {
    emitAuth('SIGNED_OUT', null);
    return { error: null };
  });
  await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));
  expect(await screen.findByText('SIGN_IN_SCREEN')).toBeTruthy();
  expect(supabase.auth.signOut).toHaveBeenCalledTimes(1);
});

test('a profile load error offers retry and sign-out instead of a blank screen', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: fakeSession() }, error: null });
  setProfile(new Error('boom'));
  await renderRouter(routes());
  expect(
    await screen.findByText('Your profile could not be loaded.', {}, { timeout: 5000 }),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
});

test('token auto-refresh follows the app state', async () => {
  const listeners: ((s: string) => void)[] = [];
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
    listeners.push(cb as (s: string) => void);
    return { remove: jest.fn() };
  });
  await renderRouter(routes());
  await screen.findByText('SIGN_IN_SCREEN');
  supabase.auth.startAutoRefresh.mockClear();
  act(() => listeners.forEach((l) => l('background')));
  expect(supabase.auth.stopAutoRefresh).toHaveBeenCalled();
  act(() => listeners.forEach((l) => l('active')));
  expect(supabase.auth.startAutoRefresh).toHaveBeenCalledTimes(1);
  spy.mockRestore();
});
