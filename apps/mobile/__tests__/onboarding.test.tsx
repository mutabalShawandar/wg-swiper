import { screen, userEvent, waitFor } from '@testing-library/react-native';
import Screen from '../app/onboarding';
import i18n from '@/i18n';
import { useSessionStore } from '@/features/auth/sessionStore';
import { renderWithProviders } from './setup/renderWithProviders';
import {
  fakeSession,
  resetSupabaseMock,
  setRpcResult,
  setTableResult,
  supabase,
} from './setup/supabaseMock';

beforeEach(async () => {
  resetSupabaseMock();
  useSessionStore.setState({ session: fakeSession(), initializing: false });
  setTableResult('profile_photos', { data: [], error: null });
  setTableResult('lifestyle_tags', { data: [], error: null });
  setTableResult('profile_tags', { data: [], error: null });
  setRpcResult('complete_onboarding', { data: null, error: null });
  await i18n.changeLanguage('en');
});

test('a seeker walks the wizard through to completion', async () => {
  const user = userEvent.setup();
  await renderWithProviders(<Screen />);

  // Step 1: basics. Next is blocked until a role and valid birthdate/name are given.
  await user.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Please choose an option.')).toBeTruthy();

  await user.press(screen.getByRole('checkbox', { name: 'Looking for a room' }));
  await user.type(screen.getByLabelText('Display name'), 'Mika');
  await user.type(screen.getByLabelText('Date of birth'), '1995-05-20');
  await user.press(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(supabase.from).toHaveBeenCalledWith('profiles'));

  // Step 2 (seeker-only): search preferences.
  expect(await screen.findByText('Search preferences')).toBeTruthy();
  await user.type(screen.getByLabelText('City'), 'Berlin');
  await user.type(screen.getByLabelText('Budget up to (€ incl. bills)'), '650');
  await user.press(screen.getByRole('button', { name: 'Next' }));

  // Step 3: lifestyle tags (optional, catalog is empty in this test).
  expect(await screen.findByText('Lifestyle')).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Next' }));

  // Step 4: photos, then finish.
  expect(await screen.findByRole('button', { name: 'Finish' })).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Finish' }));

  await waitFor(() =>
    expect(supabase.rpc).toHaveBeenCalledWith('complete_onboarding', { p_role: 'seeker' }),
  );
  // Seeker prefs are only written after `complete_onboarding`, once RLS allows it.
  await waitFor(() => expect(supabase.from).toHaveBeenCalledWith('seeker_prefs'));
});

test('a host skips the search-preferences step', async () => {
  const user = userEvent.setup();
  await renderWithProviders(<Screen />);

  await user.press(screen.getByRole('checkbox', { name: 'Offering a room' }));
  await user.type(screen.getByLabelText('Display name'), 'Sam');
  await user.type(screen.getByLabelText('Date of birth'), '1990-01-01');
  await user.press(screen.getByRole('button', { name: 'Next' }));

  expect(await screen.findByText('Lifestyle')).toBeTruthy();
});

test('rejects an under-18 birthdate before saving anything', async () => {
  const user = userEvent.setup();
  await renderWithProviders(<Screen />);

  await user.press(screen.getByRole('checkbox', { name: 'Looking for a room' }));
  await user.type(screen.getByLabelText('Display name'), 'Mika');
  await user.type(screen.getByLabelText('Date of birth'), '2015-01-01');
  await user.press(screen.getByRole('button', { name: 'Next' }));

  expect(screen.getByText('You must be at least 18 years old.')).toBeTruthy();
  expect(supabase.from).not.toHaveBeenCalledWith('profiles');
});
