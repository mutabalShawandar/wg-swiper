import { z } from 'zod';
import { WG_TYPES } from './constants';

// Messages are i18n keys; screens translate them.

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, 'profile.validation.displayNameRequired')
  .max(50, 'profile.validation.displayNameTooLong');

export const bioSchema = z.string().trim().max(500, 'profile.validation.bioTooLong');

export const citySchema = z
  .string()
  .trim()
  .min(1, 'profile.validation.cityRequired')
  .max(80, 'profile.validation.cityTooLong');

export const wgTypeSchema = z.enum(WG_TYPES);

/** DB enum `user_role`. */
export const roleSchema = z.enum(['seeker', 'host']);
export type Role = z.infer<typeof roleSchema>;

export const basicsSchema = z.object({
  displayName: displayNameSchema,
  // Plain `YYYY-MM-DD`; the server also enforces the 18+ and format checks.
  birthdate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'profile.validation.birthdateFormat')
    .refine((value) => !Number.isNaN(Date.parse(value)), 'profile.validation.birthdateInvalid')
    .refine((value) => isAtLeast18(value), 'profile.validation.birthdateUnder18'),
  role: roleSchema,
});
export type BasicsInput = z.infer<typeof basicsSchema>;

export const profileEditSchema = z.object({
  displayName: displayNameSchema,
  bio: bioSchema,
});
export type ProfileEditInput = z.infer<typeof profileEditSchema>;

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'profile.validation.dateFormat')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'profile.validation.dateInvalid');

/** Optional move-in date: an empty string means "not set" (the DB column is nullable). */
const optionalIsoDate = z.union([isoDateSchema, z.literal('')]);

export const seekerPrefsSchema = z.object({
  city: citySchema,
  budgetMax: z.coerce.number().int().min(0).max(10000, 'profile.validation.budgetRange'),
  preferredWgTypes: z.array(wgTypeSchema).max(10),
  moveInFrom: optionalIsoDate,
});
export type SeekerPrefsInput = z.infer<typeof seekerPrefsSchema>;

/** `lifestyle_tags.slug` format from `supabase/migrations/20261204102521_lifestyle_tags.sql`. */
export const tagSlugSchema = z.string().regex(/^[a-z][a-z0-9_]{1,39}$/);

export const lifestyleTagSchema = z.object({
  slug: tagSlugSchema,
  category: z.string(),
  label_de: z.string(),
  label_en: z.string(),
  sort_order: z.number(),
});
export type LifestyleTag = z.infer<typeof lifestyleTagSchema>;

// 0-5 (6 photos max), per `profile_photos.position` CHECK.
export const profilePhotoSchema = z.object({
  id: z.string().uuid(),
  path: z.string(),
  position: z.number().int().min(0).max(5),
});
export type ProfilePhoto = z.infer<typeof profilePhotoSchema>;

export const seekerPrefsRowSchema = z.object({
  city: z.string(),
  budget_min: z.number(),
  budget_max: z.number(),
  preferred_wg_types: z.array(wgTypeSchema),
  move_in_from: z.string().nullable(),
});
export type SeekerPrefsRow = z.infer<typeof seekerPrefsRowSchema>;

export const fullProfileSchema = z.object({
  id: z.string().uuid(),
  display_name: z.string().nullable(),
  bio: z.string().nullable(),
  birthdate: z.string().nullable(),
  role: roleSchema,
  onboarding_done: z.boolean(),
  locale: z.string(),
});
export type FullProfile = z.infer<typeof fullProfileSchema>;

/** First error message (an i18n key) per field, for inline display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? 'form');
    out[field] ??= issue.message;
  }
  return out;
}

/** Mirrors the server's 18+ CHECK on `profiles.birthdate` so the UI can show an inline error. */
export function isAtLeast18(birthdate: string, today = new Date()): boolean {
  const birth = new Date(birthdate);
  if (Number.isNaN(birth.getTime())) return false;
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age >= 18;
}
