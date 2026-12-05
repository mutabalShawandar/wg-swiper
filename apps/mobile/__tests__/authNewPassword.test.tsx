import { screen, userEvent, waitFor } from '@testing-library/react-native';
import i18n from '@/i18n';
import { NewPasswordScreen } from '@/features/auth';
import { renderWithProviders } from './setup/renderWithProviders';
import { resetSupabaseMock, supabase } from './setup/supabaseMock';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => mockRouter,
}));

const authError = (code: string) => Object.assign(new Error(code), { code, status: 400 });

beforeEach(async () => {
  resetSupabaseMock();
  jest.clearAllMocks();
  await i18n.changeLanguage('en');
});

test('validates the password with the same minimum-length rule as sign-up', async () => {
  const user = userEvent.setup();
  await renderWithProviders(<NewPasswordScreen />);
  await user.press(screen.getByRole('button', { name: 'Save password' }));
  expect(screen.getByText('The password must be at least 8 characters long.')).toBeTruthy();
  expect(supabase.auth.updateUser).not.toHaveBeenCalled();

  await user.type(screen.getByLabelText('New password'), 'short');
  await user.press(screen.getByRole('button', { name: 'Save password' }));
  expect(screen.getByText('The password must be at least 8 characters long.')).toBeTruthy();
  expect(supabase.auth.updateUser).not.toHaveBeenCalled();
});

test('updates the password and routes into the app normally', async () => {
  const user = userEvent.setup();
  await renderWithProviders(<NewPasswordScreen />);
  await user.type(screen.getByLabelText('New password'), 'long-enough-1');
  await user.press(screen.getByRole('button', { name: 'Save password' }));
  expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: 'long-enough-1' });
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
});

test('maps the same-password error to a translated message instead of a raw one', async () => {
  supabase.auth.updateUser.mockResolvedValue({
    data: { user: null },
    error: authError('same_password'),
  } as never);
  const user = userEvent.setup();
  await renderWithProviders(<NewPasswordScreen />);
  await user.type(screen.getByLabelText('New password'), 'long-enough-1');
  await user.press(screen.getByRole('button', { name: 'Save password' }));
  expect(
    await screen.findByText('Please choose a password different from your current one.'),
  ).toBeTruthy();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});
