import * as Linking from 'expo-linking';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import {
  consentStatusSchema,
  type ConsentMethod,
  type ConsentStatusItem,
  type ResetInput,
  type SignInInput,
  type SignUpInput,
} from './schemas';

/** Deep link that email links and OAuth return to (allow-listed in supabase/config.toml). */
export function authRedirectUrl() {
  return Linking.createURL('auth/callback');
}

export async function signInWithEmail({ email, password }: SignInInput) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUpWithEmail({ email, password }: SignUpInput) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: authRedirectUrl() },
  });
  if (error) throw error;
  // No session means email confirmation is required (prod); the screen says so.
  return { needsConfirmation: !data.session };
}

export async function requestPasswordReset({ email }: ResetInput) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: authRedirectUrl(),
  });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

// Callback deep link (issue #23). See `callback.ts` for how these are used.

/**
 * Exchanges the one-time PKCE code from an email link (recovery, signup confirmation, magic
 * link) or an OAuth redirect for a session. `redirectType` is `'recovery'` only for a
 * password-reset link, and the SDK derives that from the code verifier it stored locally when
 * `requestPasswordReset()` started the flow -- never from anything in the callback URL, so a
 * crafted `type`/`code` query param cannot make an ordinary link look like a recovery one.
 */
export async function exchangeAuthCode(code: string): Promise<{ redirectType: string | null }> {
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) throw error;
  // The installed @supabase/auth-js's shipped .d.ts doesn't declare `redirectType` on this
  // response yet even though the implementation returns it (GoTrueClient's
  // `_exchangeCodeForSession`) -- a version-skew gap in the library's own types, not ours.
  // Narrow, defensive cast instead of `any`.
  const raw = (data as unknown as { redirectType?: unknown } | null)?.redirectType;
  return { redirectType: typeof raw === 'string' ? raw : null };
}

/** Whether a session already exists right now (fresh read, not the cached store). Used to tell
 * a genuinely invalid/expired callback link apart from a benign double-delivery of a code that
 * another flow (e.g. `social.ts`'s OAuth browser session) already exchanged successfully. */
export async function hasActiveSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return !!data.session;
}

/** Sets a new password. Requires an active session -- either a normal one (settings, not built
 * yet) or the temporary one `exchangeAuthCode` establishes for a recovery link. */
export async function updatePassword({ password }: { password: string }): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

const ownProfileSchema = z.object({ id: z.string().uuid(), onboarding_done: z.boolean() });
export type OwnProfile = z.infer<typeof ownProfileSchema>;

/** Only the columns the session guard needs; RLS limits the row to the caller anyway. */
export async function fetchOwnProfile(userId: string): Promise<OwnProfile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, onboarding_done')
    .eq('id', userId)
    .single();
  if (error) throw error;
  return ownProfileSchema.parse(data);
}

// Consent (issue #22). See docs/api.md "Consent (#22)".

/** One row per document kind (terms/privacy/age_18_plus); `needs_consent` drives the guard. */
export async function fetchConsentStatus(): Promise<ConsentStatusItem[]> {
  const { data, error } = await supabase.rpc('get_consent_status');
  if (error) throw error;
  return consentStatusSchema.parse(data);
}

/**
 * Records consent to the current terms/privacy versions (and implicitly the current
 * age_18_plus version). The server rejects a version that is no longer current (`P0004`), so
 * callers should read `currentVersion` from a fresh `fetchConsentStatus()` result, not a cached
 * constant.
 */
export async function recordConsent(input: {
  termsVersion: number;
  privacyVersion: number;
  method: ConsentMethod;
}): Promise<void> {
  const { error } = await supabase.rpc('record_consent', {
    p_terms_version: input.termsVersion,
    p_privacy_version: input.privacyVersion,
    p_method: input.method,
  });
  if (error) throw error;
}
