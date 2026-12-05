import { screen, userEvent } from '@testing-library/react-native';
import Screen from '../app/(tabs)/matches/index';
import i18n from '@/i18n';
import { useSessionStore } from '@/features/auth/sessionStore';
import { renderWithProviders } from './setup/renderWithProviders';
import { fakeSession, resetSupabaseMock, setRpcResult } from './setup/supabaseMock';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => mockRouter,
}));

const MATCH = {
  match_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  matched_at: '2026-12-01T10:00:00Z',
  profile_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  role: 'seeker',
  display_name: 'Mika',
  age: 27,
  bio: null,
  tag_slugs: [],
  photo_paths: [],
};

beforeEach(async () => {
  resetSupabaseMock();
  jest.clearAllMocks();
  useSessionStore.setState({ session: fakeSession(), initializing: false });
  await i18n.changeLanguage('en');
});

test('shows the list of matches and opens the thread on tap', async () => {
  setRpcResult('get_matches', { data: [MATCH], error: null });
  const user = userEvent.setup();
  await renderWithProviders(<Screen />);

  const row = await screen.findByRole('button', { name: 'Open chat with Mika' });
  expect(screen.getByText('Mika, 27')).toBeTruthy();

  await user.press(row);
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/(tabs)/matches/[matchId]',
    params: { matchId: MATCH.match_id, otherName: 'Mika' },
  });
});

test('shows the empty state when there are no matches', async () => {
  setRpcResult('get_matches', { data: [], error: null });
  await renderWithProviders(<Screen />);
  expect(await screen.findByText('No matches yet')).toBeTruthy();
});

test('shows a retry affordance when matches fail to load', async () => {
  setRpcResult('get_matches', { data: null, error: new Error('boom') });
  await renderWithProviders(<Screen />);
  expect(await screen.findByText('Matches could not be loaded.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});
