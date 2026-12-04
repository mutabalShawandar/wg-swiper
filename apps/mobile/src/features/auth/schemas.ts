import { z } from 'zod';

// Messages are i18n keys; screens translate them.
const email = z
  .string()
  .trim()
  .min(1, 'auth.validation.emailRequired')
  .email('auth.validation.emailInvalid');

// Matches `minimum_password_length` in supabase/config.toml; the server enforces it too.
export const PASSWORD_MIN = 8;

export const signInSchema = z.object({
  email,
  password: z.string().min(1, 'auth.validation.passwordRequired'),
});

export const signUpSchema = z.object({
  email,
  password: z
    .string()
    .min(PASSWORD_MIN, 'auth.validation.passwordTooShort')
    .max(72, 'auth.validation.passwordTooLong'),
  confirmAdult: z.literal(true, { message: 'auth.validation.adultRequired' }),
  acceptTerms: z.literal(true, { message: 'auth.validation.termsRequired' }),
  acceptPrivacy: z.literal(true, { message: 'auth.validation.privacyRequired' }),
});

export const resetSchema = z.object({ email });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ResetInput = z.infer<typeof resetSchema>;

/** First error message (an i18n key) per field, for inline display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? 'form');
    out[field] ??= issue.message;
  }
  return out;
}
