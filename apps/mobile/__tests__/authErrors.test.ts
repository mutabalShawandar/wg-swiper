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
