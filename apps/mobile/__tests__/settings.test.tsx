import { screen, userEvent } from '@testing-library/react-native';
import Screen from '../app/(tabs)/settings';
import i18n from '@/i18n';
import { renderWithProviders } from './setup/renderWithProviders';
import { resetSupabaseMock, supabase } from './setup/supabaseMock';

beforeEach(async () => {
  resetSupabaseMock();
  await i18n.changeLanguage('en');
});

test('settings screen renders translated placeholder', async () => {
  await renderWithProviders(<Screen />);
  expect(screen.getByRole('header')).toBeTruthy();
  expect(screen.getByText('Coming soon')).toBeTruthy();
});

test('sign out is reachable from settings and calls Supabase', async () => {
  await renderWithProviders(<Screen />);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));
  expect(supabase.auth.signOut).toHaveBeenCalledTimes(1);
});

test('a failed sign-out is reported', async () => {
  supabase.auth.signOut.mockResolvedValue({ error: new Error('offline') } as never);
  await renderWithProviders(<Screen />);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));
  expect(await screen.findByText('Sign-out failed. Please try again.')).toBeTruthy();
});
