import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { z } from 'zod';
import { supabase, supabaseAnonKey, supabaseUrl } from '@/lib/supabase';
import { authRedirectUrl } from './api';
import { AuthCancelledError, ProviderNotConfiguredError } from './errors';

export type SocialProvider = 'apple' | 'google';

/**
 * Store rule (App Store 4.8): if any third-party login is offered, Sign in with Apple must be
 * offered too. Apple goes first. Use this instead of hard-coding the button list.
 */
export function visibleSocialProviders(wanted: SocialProvider[]): SocialProvider[] {
  if (wanted.length === 0) return [];
  return ['apple', ...wanted.filter((p) => p !== 'apple')];
}

const settingsSchema = z.object({ external: z.record(z.string(), z.boolean()) });

/** Public GoTrue settings: which providers the project has enabled (no user data). */
async function fetchEnabledProviders(): Promise<Record<string, boolean>> {
  const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
    headers: { apikey: supabaseAnonKey },
  });
  if (!res.ok) throw new Error(`settings ${res.status}`);
  return settingsSchema.parse(await res.json()).external;
}

export async function signInWithProvider(provider: SocialProvider): Promise<void> {
  // Check first so a disabled provider (e.g. local dev) shows a friendly message instead of a
  // raw JSON error page in the browser. If the check itself fails, let the flow report it.
  const enabled = await fetchEnabledProviders().catch(() => null);
  if (enabled && !enabled[provider]) throw new ProviderNotConfiguredError(provider);

  if (
    provider === 'apple' &&
    Platform.OS === 'ios' &&
    (await AppleAuthentication.isAvailableAsync())
  ) {
    return signInWithAppleNative();
  }
  return signInWithBrowser(provider);
}

async function signInWithAppleNative() {
  // Apple gets the SHA-256 of the nonce, Supabase the raw value, which binds the id token to
  // this request and prevents replay.
  const rawNonce = Array.from(Crypto.getRandomBytes(32), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      // Email only: the display name is collected in onboarding (minimal data).
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new AuthCancelledError();
    throw e;
  }
  if (!credential.identityToken) throw new Error('apple_no_identity_token');
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) throw error;
}

/** OAuth in the system browser with PKCE; the code returns to the app's callback deep link. */
async function signInWithBrowser(provider: SocialProvider) {
  const redirectTo = authRedirectUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') throw new AuthCancelledError();
  const params = new URL(result.url).searchParams;
  const code = params.get('code');
  if (!code) throw new Error(params.get('error_code') ?? params.get('error') ?? 'oauth_no_code');
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
}
