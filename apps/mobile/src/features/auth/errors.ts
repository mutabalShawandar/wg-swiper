/** Thrown when a social provider is not enabled on the Supabase project (e.g. locally). */
export class ProviderNotConfiguredError extends Error {
  constructor(public provider: string) {
    super('provider_not_configured');
  }
}

/** Thrown when the user closes the Apple sheet or the browser; not shown as an error. */
export class AuthCancelledError extends Error {
  constructor() {
    super('cancelled');
  }
}

type MaybeAuthError = { code?: unknown; status?: unknown; message?: unknown; name?: unknown };

/**
 * Maps any auth failure to an i18n key. Server messages are never shown verbatim: they can be
 * English-only or reveal more than needed.
 */
export function authErrorKey(error: unknown): string {
  if (error instanceof ProviderNotConfiguredError) return 'auth.errors.providerNotConfigured';
  const e = (error ?? {}) as MaybeAuthError;
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  switch (code) {
    case 'invalid_credentials':
      return 'auth.errors.invalidCredentials';
    case 'email_not_confirmed':
      return 'auth.errors.emailNotConfirmed';
    case 'user_already_exists':
    case 'email_exists':
      return 'auth.errors.userExists';
    case 'weak_password':
      return 'auth.errors.weakPassword';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'auth.errors.rateLimited';
    case 'provider_disabled':
    case 'email_provider_disabled':
    case 'signup_disabled':
      return 'auth.errors.providerNotConfigured';
    // record_consent() (docs/api.md "Consent (#22)"): the version sent is no longer current
    // (e.g. a new document was published between loading the screen and submitting).
    case 'P0004':
      return 'auth.consent.errors.staleVersion';
    // Callback deep link (issue #23): the email link itself reports as expired (query params,
    // not an exchange attempt).
    case 'otp_expired':
      return 'auth.callback.errors.expired';
    // Exchange failed for a reason other than expiry: wrong device/browser, storage cleared,
    // or the code was already used. `access_denied` is GoTrue's generic link-rejected error
    // (distinct from the OAuth-cancel case in social.ts, which never sets `.code`).
    case 'flow_state_not_found':
    case 'flow_state_expired':
    case 'bad_code_verifier':
    case 'pkce_code_verifier_not_found':
    case 'access_denied':
      return 'auth.callback.errors.invalidLink';
    // updateUser({ password }) on the new-password screen: the chosen password is the same as
    // the current one.
    case 'same_password':
      return 'auth.newPassword.errors.samePassword';
  }
  if (message.includes('provider is not enabled') || message.includes('unsupported provider')) {
    return 'auth.errors.providerNotConfigured';
  }
  if (e.name === 'AuthRetryableFetchError' || message.includes('network request failed')) {
    return 'auth.errors.network';
  }
  return 'auth.errors.generic';
}
