import { exchangeAuthCode, hasActiveSession } from './api';
import { authErrorKey } from './errors';
import { callbackParamsSchema, type CallbackParams } from './schemas';

export type CallbackOutcome =
  /** Password-reset link: route to the new-password screen. */
  | { kind: 'recovery' }
  /** Email-confirmation, magic-link, or OAuth code: session now exists, let the guard route. */
  | { kind: 'signedIn' }
  /** Nothing to do (no recognised params, or a benign double-delivery) -- just go home. */
  | { kind: 'noop' }
  /** Invalid, expired or already-used link. */
  | { kind: 'error'; errorKey: string };

/**
 * Decides what `wgswiper://auth/callback`'s deep link means, exchanging the one-time PKCE code
 * if there is one. The route itself only reaches this component once expo-router has already
 * matched the incoming URL's scheme/host/path, so there's nothing further to validate about the
 * URL's origin -- but the *contents* (`code`, `error*`) are still never trusted as proof of a
 * session on their own: `code` only ever becomes a session via the Supabase SDK
 * (`exchangeAuthCode` -> `supabase.auth.exchangeCodeForSession`), and whether that session is a
 * password-recovery one comes back from the SDK (sourced from the locally stored PKCE
 * verifier), never from a URL parameter such as `type`.
 */
export async function resolveAuthCallback(
  rawParams: Record<string, string | string[] | undefined>,
): Promise<CallbackOutcome> {
  const parsed = callbackParamsSchema.safeParse(rawParams);
  const params: CallbackParams = parsed.success
    ? parsed.data
    : { code: undefined, error: undefined, error_code: undefined };

  // Supabase reports an invalid/expired/revoked link via query params, not a code to exchange,
  // e.g. `?error=access_denied&error_code=otp_expired&error_description=...`.
  if (params.error || params.error_code) {
    return { kind: 'error', errorKey: authErrorKey({ code: params.error_code ?? params.error }) };
  }

  if (!params.code) return { kind: 'noop' };

  try {
    const { redirectType } = await exchangeAuthCode(params.code);
    return redirectType === 'recovery' ? { kind: 'recovery' } : { kind: 'signedIn' };
  } catch (error) {
    // The same code can legitimately reach this route twice: an OAuth redirect is normally
    // exchanged by the browser session that started it (social.ts), but the OS may also deliver
    // the same deep link to the app. A PKCE code is single-use, so a second exchange attempt
    // fails -- if a session already exists at that point, treat it as that benign double
    // delivery rather than showing an already-signed-in user a scary error.
    if (await hasActiveSession()) return { kind: 'noop' };
    return { kind: 'error', errorKey: authErrorKey(error) };
  }
}
