import { authErrorKey, ProviderNotConfiguredError } from '@/features/auth/errors';
import de from '../src/i18n/de.json';
import en from '../src/i18n/en.json';

test('auth errors map to translated keys, never to raw server text', () => {
  const cases: [unknown, string][] = [
    [{ code: 'invalid_credentials' }, 'invalidCredentials'],
    [{ code: 'user_already_exists' }, 'userExists'],
    [{ code: 'weak_password' }, 'weakPassword'],
    [{ code: 'over_request_rate_limit' }, 'rateLimited'],
    [{ message: 'Unsupported provider: provider is not enabled' }, 'providerNotConfigured'],
    [new ProviderNotConfiguredError('google'), 'providerNotConfigured'],
    [{ name: 'AuthRetryableFetchError', message: 'Network request failed' }, 'network'],
    [new Error('something odd'), 'generic'],
    [undefined, 'generic'],
  ];
  for (const [error, key] of cases) {
    expect(authErrorKey(error)).toBe(`auth.errors.${key}`);
    expect((de.auth.errors as Record<string, string>)[key]).toBeTruthy();
    expect((en.auth.errors as Record<string, string>)[key]).toBeTruthy();
  }
});

// Issue #23: the callback deep link and the new-password screen map GoTrue's own error codes,
// never show the server's raw text.
test('callback and new-password errors map to translated keys', () => {
  const cases: [unknown, string][] = [
    [{ code: 'otp_expired' }, 'auth.callback.errors.expired'],
    [{ code: 'flow_state_not_found' }, 'auth.callback.errors.invalidLink'],
    [{ code: 'flow_state_expired' }, 'auth.callback.errors.invalidLink'],
    [{ code: 'bad_code_verifier' }, 'auth.callback.errors.invalidLink'],
    [{ code: 'pkce_code_verifier_not_found' }, 'auth.callback.errors.invalidLink'],
    [{ code: 'access_denied' }, 'auth.callback.errors.invalidLink'],
    [{ code: 'same_password' }, 'auth.newPassword.errors.samePassword'],
  ];
  const atPath = (o: object, path: string) =>
    path.split('.').reduce<unknown>((acc, part) => (acc as Record<string, unknown>)[part], o);
  for (const [error, key] of cases) {
    expect(authErrorKey(error)).toBe(key);
    expect(atPath(de, key)).toBeTruthy();
    expect(atPath(en, key)).toBeTruthy();
  }
});
