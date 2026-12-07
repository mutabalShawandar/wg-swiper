import * as WebBrowser from 'expo-web-browser';
import { z } from 'zod';
import { supabase, supabaseAnonKey, supabaseUrl } from '@/lib/supabase';
import { authRedirectUrl } from './api';
import { AuthCancelledError, ProviderNotConfiguredError } from './errors';

// Apple sign-in was removed (no Apple developer account to configure/test it); see issue #54.
// App Store 4.8 requires Sign in with Apple wherever another third-party login is offered, so
// this is a tracked gap, not a long-term choice: Apple must come back before any App Store
// submission, alongside Google.
export type SocialProvider = 'google';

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

  return signInWithBrowser(provider);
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
