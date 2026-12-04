import { screen, userEvent } from '@testing-library/react-native';
import i18n from '@/i18n';
import { ForgotPasswordScreen, SignInScreen, SignUpScreen } from '@/features/auth';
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

describe('sign in', () => {
  test('validates empty and malformed input before calling Supabase', async () => {
    const user = userEvent.setup();
    await renderWithProviders(<SignInScreen />);
    await user.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Please enter your email address.')).toBeTruthy();
    expect(screen.getByText('Please enter your password.')).toBeTruthy();

    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Please enter a valid email address.')).toBeTruthy();
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  test('submits trimmed credentials and shows a translated error', async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: authError('invalid_credentials'),
    } as never);
    const user = userEvent.setup();
    await renderWithProviders(<SignInScreen />);
    await user.type(screen.getByLabelText('Email'), '  person@example.com ');
    await user.type(screen.getByLabelText('Password'), 'secret-pass');
    await user.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'person@example.com',
      password: 'secret-pass',
    });
    expect(await screen.findByText('Email or password is incorrect.')).toBeTruthy();
  });

  test('shows German text by default', async () => {
    await i18n.changeLanguage('de');
    await renderWithProviders(<SignInScreen />);
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mit Apple fortfahren' })).toBeTruthy();
  });

  test('offers Apple wherever Google is offered', async () => {
    await renderWithProviders(<SignInScreen />);
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue with Apple' })).toBeTruthy();
  });
});

describe('sign up', () => {
  test('consent checkboxes start unchecked and are required', async () => {
    const user = userEvent.setup();
    await renderWithProviders(<SignUpScreen />);
    expect(screen.getByText(/for people aged 18 and over only/)).toBeTruthy();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    for (const box of boxes) expect(box.props.accessibilityState).toEqual({ checked: false });

    await user.type(screen.getByLabelText('Email'), 'new@example.com');
    await user.type(screen.getByLabelText('Password'), 'long-enough-1');
    await user.press(screen.getByRole('button', { name: 'Sign up' }));
    expect(screen.getByText('You must be at least 18 years old.')).toBeTruthy();
    expect(screen.getByText('Please accept the terms of use.')).toBeTruthy();
    expect(screen.getByText('Please confirm the privacy policy.')).toBeTruthy();
    expect(supabase.auth.signUp).not.toHaveBeenCalled();

    // Social sign-up is blocked by the same consents.
    await user.press(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(supabase.auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  test('signs up once all consents are given and the password is long enough', async () => {
    const user = userEvent.setup();
    await renderWithProviders(<SignUpScreen />);
    await user.type(screen.getByLabelText('Email'), 'new@example.com');
    await user.type(screen.getByLabelText('Password'), 'short');
    for (const box of screen.getAllByRole('checkbox')) await user.press(box);
    await user.press(screen.getByRole('button', { name: 'Sign up' }));
    expect(screen.getByText('The password must be at least 8 characters long.')).toBeTruthy();
    expect(supabase.auth.signUp).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Password'), '-but-now-longer');
    await user.press(screen.getByRole('button', { name: 'Sign up' }));
    expect(supabase.auth.signUp).toHaveBeenCalledWith({
      email: 'new@example.com',
      password: 'short-but-now-longer',
      options: { emailRedirectTo: expect.stringContaining('auth/callback') },
    });
    // No session returned: confirmation needed (production setting).
    expect(await screen.findByText(/please confirm your email address/)).toBeTruthy();
  });
});

describe('password reset', () => {
  test('requests a reset and answers neutrally', async () => {
    const user = userEvent.setup();
    await renderWithProviders(<ForgotPasswordScreen />);
    await user.type(screen.getByLabelText('Email'), 'person@example.com');
    await user.press(screen.getByRole('button', { name: 'Send link' }));
    expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('person@example.com', {
      redirectTo: expect.stringContaining('auth/callback'),
    });
    expect(
      await screen.findByText('If an account with this address exists, we have sent you an email.'),
    ).toBeTruthy();
  });

  test('shows a rate-limit error', async () => {
    supabase.auth.resetPasswordForEmail.mockResolvedValue({
      data: {},
      error: authError('over_email_send_rate_limit'),
    } as never);
    const user = userEvent.setup();
    await renderWithProviders(<ForgotPasswordScreen />);
    await user.type(screen.getByLabelText('Email'), 'person@example.com');
    await user.press(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByText(/Too many attempts/)).toBeTruthy();
  });
});
