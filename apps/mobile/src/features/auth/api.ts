import * as Linking from 'expo-linking';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import type { ResetInput, SignInInput, SignUpInput } from './schemas';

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
