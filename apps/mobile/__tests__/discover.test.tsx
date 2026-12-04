import { render, screen, userEvent } from '@testing-library/react-native';
import Screen from '../app/(tabs)/discover';
import i18n from '@/i18n';
import { mockCards } from '@/features/discover/mockCards';

jest.useFakeTimers();

test('discover screen renders the mock deck in German by default', async () => {
  await i18n.changeLanguage('de');
  await render(<Screen />);
  const first = mockCards[0]!;
  const name = first.kind === 'seeker' ? first.displayName : first.title;
  expect(screen.getByRole('button', { name: `${name} liken` })).toBeTruthy();
  expect(screen.getByRole('button', { name: `${name} überspringen` })).toBeTruthy();
});

test('restart from the empty state brings the first card back', async () => {
  await i18n.changeLanguage('en');
  const user = userEvent.setup();
  await render(<Screen />);
  for (let i = 0; i < mockCards.length; i++) {
    await user.press(screen.getByRole('button', { name: /^Pass on / }));
  }
  await user.press(screen.getByRole('button', { name: 'Start over' }));
  expect(screen.getAllByRole('button', { name: /^Like / })).toHaveLength(1);
});
