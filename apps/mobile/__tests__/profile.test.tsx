import { screen } from '@testing-library/react-native';
import Screen from '../app/(tabs)/profile';
import i18n from '@/i18n';
import { useSessionStore } from '@/features/auth/sessionStore';
import { renderWithProviders } from './setup/renderWithProviders';
import { fakeSession, resetSupabaseMock, setTableResult, USER_ID } from './setup/supabaseMock';

const FULL_PROFILE = {
  id: USER_ID,
  display_name: 'Mika',
  bio: 'Loves plants.',
  birthdate: '1995-05-20',
  role: 'seeker',
  onboarding_done: true,
  locale: 'en',
};

beforeEach(async () => {
  resetSupabaseMock();
  useSessionStore.setState({ session: fakeSession(), initializing: false });
  setTableResult('profiles', { data: FULL_PROFILE, error: null });
  setTableResult('seeker_prefs', { data: null, error: null });
  setTableResult('profile_tags', { data: [], error: null });
  setTableResult('profile_photos', { data: [], error: null });
  setTableResult('lifestyle_tags', {
    data: [
      {
        slug: 'night_owl',
        category: 'schedule',
        label_de: 'Nachteule',
        label_en: 'Night owl',
        sort_order: 1,
      },
    ],
    error: null,
  });
  await i18n.changeLanguage('en');
});

test('shows the loaded profile with its basics, tags and seeker prefs sections', async () => {
  await renderWithProviders(<Screen />);
  expect(await screen.findByRole('header', { name: 'Your profile' })).toBeTruthy();
  expect(screen.getByLabelText('Display name').props.value).toBe('Mika');
  expect(screen.getByLabelText('About me').props.value).toBe('Loves plants.');
  // Birthdate is shown read-only, never as an editable field.
  expect(screen.getByText('1995-05-20')).toBeTruthy();
  expect(await screen.findByRole('checkbox', { name: 'Night owl' })).toBeTruthy();
  expect(screen.getByText('Search preferences')).toBeTruthy();
  expect(screen.getByText('No photos yet.')).toBeTruthy();
});

test('shows a retry affordance when the profile fails to load', async () => {
  setTableResult('profiles', { data: null, error: new Error('boom') });
  await renderWithProviders(<Screen />);
  expect(await screen.findByText('Your profile could not be loaded.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});
