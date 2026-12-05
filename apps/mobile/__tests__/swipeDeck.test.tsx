import { screen, userEvent } from '@testing-library/react-native';
import i18n from '@/i18n';
import { SwipeDeck } from '@/features/discover/SwipeDeck';
import type { DiscoverCard } from '@/features/discover/types';
import { renderWithProviders } from './setup/renderWithProviders';
import { resetSupabaseMock } from './setup/supabaseMock';

jest.useFakeTimers();

const cards: DiscoverCard[] = [
  {
    kind: 'seeker',
    id: 's1',
    displayName: 'Mia',
    age: 26,
    city: 'Berlin',
    budgetMax: 500,
    moveInFrom: '2027-03-01',
    photos: [],
    tags: ['very_tidy'],
  },
  {
    kind: 'listing',
    id: 'l1',
    city: 'Köln',
    district: 'Ehrenfeld',
    rentWarm: 600,
    roomSize: 15,
    wgType: 'gemischte_wg',
    wgSize: 3,
    availableFrom: '2027-01-01',
    photos: [],
    tags: [],
  },
];

beforeEach(async () => {
  resetSupabaseMock();
  await i18n.changeLanguage('en');
});

test('like and pass buttons call callbacks and advance the stack, then show empty state', async () => {
  const onLike = jest.fn();
  const onPass = jest.fn();
  const onRestart = jest.fn();
  const user = userEvent.setup();
  await renderWithProviders(
    <SwipeDeck cards={cards} onLike={onLike} onPass={onPass} onRestart={onRestart} />,
  );

  expect(screen.getByRole('header', { name: 'Mia, 26' })).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Like Mia' }));
  expect(onLike).toHaveBeenCalledWith(cards[0]);

  // A listing card has no title (`wg_type` has no such DB column, see `types.ts`); the heading
  // is synthesized from the WG type and place instead, and the a11y name used by the like/pass
  // buttons falls back to the place too.
  expect(screen.getByRole('header', { name: 'Mixed flatshare in Ehrenfeld' })).toBeTruthy();
  expect(screen.getByText('Ehrenfeld, Köln')).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Pass on Ehrenfeld' }));
  expect(onPass).toHaveBeenCalledWith(cards[1]);
  expect(onLike).toHaveBeenCalledTimes(1);

  expect(screen.getByRole('header', { name: 'That is all for now' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Like/ })).toBeNull();
  await user.press(screen.getByRole('button', { name: 'Refresh' }));
  expect(onRestart).toHaveBeenCalled();
});

test('empty list renders the empty state without a restart action', async () => {
  await renderWithProviders(<SwipeDeck cards={[]} onLike={jest.fn()} onPass={jest.fn()} />);
  expect(screen.getByText('That is all for now')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

test('shows a loading state instead of the empty state while the next page is in flight', async () => {
  await renderWithProviders(
    <SwipeDeck cards={[]} onLike={jest.fn()} onPass={jest.fn()} isLoadingMore />,
  );
  expect(screen.getByText('Loading suggestions …')).toBeTruthy();
  expect(screen.queryByText('That is all for now')).toBeNull();
});

test('card shows age and city but never a birthdate field', async () => {
  await renderWithProviders(<SwipeDeck cards={cards} onLike={jest.fn()} onPass={jest.fn()} />);
  expect(screen.getByText('Berlin')).toBeTruthy();
  expect(screen.getByText('Budget up to €500 incl. bills')).toBeTruthy();
  expect(screen.queryByText(/birth|geburt/i)).toBeNull();
});
