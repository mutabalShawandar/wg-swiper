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

// Consent (issue #22): mirrors supabase/migrations/20261205144626_consent_records.sql.
export const consentDocumentKindSchema = z.enum(['terms', 'privacy', 'age_18_plus']);
export const consentMethodSchema = z.enum(['signup_checkbox', 'reconsent_checkbox']);
export type ConsentMethod = z.infer<typeof consentMethodSchema>;

/** One row per document kind, as returned by the `get_consent_status()` RPC. */
export const consentStatusItemSchema = z.object({
  kind: consentDocumentKindSchema,
  current_version: z.number().int(),
  // null = never consented to this kind.
  consented_version: z.number().int().nullable(),
  needs_consent: z.boolean(),
});
export const consentStatusSchema = z.array(consentStatusItemSchema);
export type ConsentStatusItem = z.infer<typeof consentStatusItemSchema>;

/** First error message (an i18n key) per field, for inline display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? 'form');
    out[field] ??= issue.message;
  }
  return out;
}
