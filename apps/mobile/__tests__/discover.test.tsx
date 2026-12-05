import { screen, userEvent, waitFor } from '@testing-library/react-native';
import Screen from '../app/(tabs)/discover';
import i18n from '@/i18n';
import { renderWithProviders } from './setup/renderWithProviders';
import { resetSupabaseMock, setRpcResult, setTableResult } from './setup/supabaseMock';

const HOST_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const LISTING_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

// One page, one row: a host/"listing" card (the caller is a seeker; see `docs/api.md`
// "get_discovery_feed"). Shorter than `FEED_PAGE_SIZE`, so the feed has no next page.
const LISTING_ROW = {
  profile_id: HOST_ID,
  role: 'host',
  display_name: 'Host Test',
  age: 35,
  bio: null,
  tag_slugs: [],
  photo_paths: [],
  city: 'Berlin',
  district: 'Neukölln',
  plz: '12043',
  distance_km: 5,
  listings: [
    {
      id: LISTING_ID,
      city: 'Berlin',
      district: 'Neukölln',
      plz: '12043',
      rent_cold: 480,
      rent_warm: 580,
      room_size: 16,
      furnished: true,
      available_from: '2027-02-01',
      available_until: null,
      wg_size: 3,
      wg_type: 'berufstaetigen_wg',
      anmeldung: false,
      description: 'Ruhige WG mit Balkon.',
      distance_km: 5,
      photo_paths: [],
    },
  ],
  budget_min: null,
  budget_max: null,
  move_in_from: null,
  move_in_to: null,
  cursor: `5:${HOST_ID}`,
};

beforeEach(async () => {
  resetSupabaseMock();
  setTableResult('lifestyle_tags', { data: [], error: null });
  await i18n.changeLanguage('en');
});

test('shows a real host card from get_discovery_feed and likes it, surfacing a new match', async () => {
  setRpcResult('get_discovery_feed', { data: [LISTING_ROW], error: null });
  setRpcResult('swipe', { data: [{ matched: true, match_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' }], error: null });
  const user = userEvent.setup();
  await renderWithProviders(<Screen />);

  expect(await screen.findByRole('header', { name: 'Working-professionals flatshare in Neukölln' })).toBeTruthy();
  expect(screen.queryByText(/geburt|birth/i)).toBeNull();

  await user.press(screen.getByRole('button', { name: 'Like Neukölln' }));

  expect(await screen.findByText('New match!')).toBeTruthy();
  expect(screen.getByText('You both liked each other. Check your Matches tab.')).toBeTruthy();
});

test('pass calls swipe with the pass direction and shows no match banner when matched is false', async () => {
  setRpcResult('get_discovery_feed', { data: [LISTING_ROW], error: null });
  setRpcResult('swipe', { data: [{ matched: false, match_id: null }], error: null });
  const user = userEvent.setup();
  await renderWithProviders(<Screen />);

  await screen.findByRole('header', { name: 'Working-professionals flatshare in Neukölln' });
  await user.press(screen.getByRole('button', { name: 'Pass on Neukölln' }));

  await screen.findByText('That is all for now');
  expect(screen.queryByText('New match!')).toBeNull();
});

test('shows the empty state when the feed has no candidates', async () => {
  setRpcResult('get_discovery_feed', { data: [], error: null });
  await renderWithProviders(<Screen />);
  expect(await screen.findByText('That is all for now')).toBeTruthy();
});

test('shows a retry affordance when the feed fails to load', async () => {
  setRpcResult('get_discovery_feed', { data: null, error: new Error('boom') });
  await renderWithProviders(<Screen />);
  expect(await screen.findByText('Suggestions could not be loaded.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('maps a "target not available" swipe error to a specific message', async () => {
  setRpcResult('get_discovery_feed', { data: [LISTING_ROW], error: null });
  setRpcResult('swipe', { data: null, error: { code: 'P0002', message: 'target not available' } });
  const user = userEvent.setup();
  await renderWithProviders(<Screen />);

  await screen.findByRole('header', { name: 'Working-professionals flatshare in Neukölln' });
  await user.press(screen.getByRole('button', { name: 'Like Neukölln' }));

  expect(await screen.findByText('This profile is no longer available.')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('New match!')).toBeNull());
});
