import { render, screen, userEvent } from '@testing-library/react-native';
import { Avatar, Button, Card, Chip, Photo, Text } from '@/ui';

jest.useFakeTimers();

test('Text renders with font scaling enabled by default', async () => {
  await render(<Text variant="title">Hallo</Text>);
  expect(screen.getByText('Hallo').props.allowFontScaling).toBe(true);
});

test('primary button exposes role, label and fires onPress', async () => {
  const onPress = jest.fn();
  await render(<Button label="Speichern" onPress={onPress} />);
  const button = screen.getByRole('button', { name: 'Speichern' });
  expect(button.props.hitSlop).toBeTruthy();
  await userEvent.setup().press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('secondary button can override its accessibility label', async () => {
  await render(
    <Button variant="secondary" label="OK" accessibilityLabel="Bestätigen" onPress={() => {}} />,
  );
  expect(screen.getByRole('button', { name: 'Bestätigen' })).toBeTruthy();
});

test('disabled icon button is labelled and does not fire', async () => {
  const onPress = jest.fn();
  await render(
    <Button variant="icon" icon="heart" accessibilityLabel="Liken" disabled onPress={onPress} />,
  );
  const button = screen.getByRole('button', { name: 'Liken' });
  expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  await userEvent.setup().press(button);
  expect(onPress).not.toHaveBeenCalled();
});

test('Card renders children', async () => {
  await render(
    <Card testID="card">
      <Text>Inhalt</Text>
    </Card>,
  );
  expect(screen.getByTestId('card')).toBeTruthy();
  expect(screen.getByText('Inhalt')).toBeTruthy();
});

test('Chip is announced by its label', async () => {
  await render(<Chip label="Nichtraucher*in" />);
  expect(screen.getByLabelText('Nichtraucher*in')).toBeTruthy();
});

test('Chip with onPress becomes a toggle that reports its selected state', async () => {
  const onPress = jest.fn();
  await render(<Chip label="Vegan" onPress={onPress} selected={false} />);
  const chip = screen.getByRole('checkbox', { name: 'Vegan' });
  expect(chip.props.accessibilityState).toEqual({ checked: false });
  await userEvent.setup().press(chip);
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('Photo without uri shows placeholder and keeps its label', async () => {
  await render(<Photo accessibilityLabel="Zimmerfoto" testID="photo" />);
  expect(screen.getByRole('image', { name: 'Zimmerfoto' })).toBeTruthy();
  expect(screen.getByTestId('photo-placeholder')).toBeTruthy();
});

test('Avatar with uri renders the image instead of the placeholder', async () => {
  await render(
    <Avatar uri="https://example.invalid/a.jpg" accessibilityLabel="Profilfoto" testID="avatar" />,
  );
  expect(screen.getByRole('image', { name: 'Profilfoto' })).toBeTruthy();
  expect(screen.queryByTestId('avatar-placeholder')).toBeNull();
});
