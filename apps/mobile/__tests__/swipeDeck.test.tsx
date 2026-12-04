import { render, screen, userEvent } from '@testing-library/react-native';
import i18n from '@/i18n';
import { SwipeDeck } from '@/features/discover/SwipeDeck';
import type { DiscoverCard } from '@/features/discover/types';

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
    tags: ['tidy'],
  },
  {
    kind: 'listing',
    id: 'l1',
    title: 'Zimmer am Park',
    city: 'Köln',
    district: 'Ehrenfeld',
    rentWarm: 600,
    roomSize: 15,
    wgType: 'mixed',
    wgSize: 3,
    availableFrom: '2027-01-01',
    photos: [],
    tags: [],
  },
];

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

test('like and pass buttons call callbacks and advance the stack, then show empty state', async () => {
  const onLike = jest.fn();
  const onPass = jest.fn();
  const onRestart = jest.fn();
  const user = userEvent.setup();
  await render(<SwipeDeck cards={cards} onLike={onLike} onPass={onPass} onRestart={onRestart} />);

  expect(screen.getByRole('header', { name: 'Mia, 26' })).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Like Mia' }));
  expect(onLike).toHaveBeenCalledWith(cards[0]);

  expect(screen.getByRole('header', { name: 'Zimmer am Park' })).toBeTruthy();
  expect(screen.getByText('Ehrenfeld, Köln')).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Pass on Zimmer am Park' }));
  expect(onPass).toHaveBeenCalledWith(cards[1]);
  expect(onLike).toHaveBeenCalledTimes(1);

  expect(screen.getByRole('header', { name: 'That is all for now' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Like/ })).toBeNull();
  await user.press(screen.getByRole('button', { name: 'Start over' }));
  expect(onRestart).toHaveBeenCalled();
});

test('empty list renders the empty state without a restart action', async () => {
  await render(<SwipeDeck cards={[]} onLike={jest.fn()} onPass={jest.fn()} />);
  expect(screen.getByText('That is all for now')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

test('card shows age and city but never a birthdate field', async () => {
  await render(<SwipeDeck cards={cards} onLike={jest.fn()} onPass={jest.fn()} />);
  expect(screen.getByText('Berlin')).toBeTruthy();
  expect(screen.getByText('Budget up to €500 incl. bills')).toBeTruthy();
  expect(screen.queryByText(/birth|geburt/i)).toBeNull();
});
