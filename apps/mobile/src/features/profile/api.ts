import * as Crypto from 'expo-crypto';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import {
  DEFAULT_SEEKER_RADIUS_KM,
  GEOCODE_CITY_FUNCTION,
  GEOCODE_TIMEOUT_MS,
  MAX_PHOTOS,
  PHOTO_SIGNED_URL_TTL,
  PROFILE_PHOTO_BUCKET,
  ALLOWED_PHOTO_EXTENSIONS,
} from './constants';
import {
  fullProfileSchema,
  lifestyleTagSchema,
  profilePhotoSchema,
  seekerPrefsRowSchema,
  type BasicsInput,
  type FullProfile,
  type LifestyleTag,
  type ProfileEditInput,
  type ProfilePhoto,
  type Role,
  type SeekerPrefsInput,
  type SeekerPrefsRow,
} from './schemas';

/** Full own-profile row (beyond the guard's narrow `id, onboarding_done` select). */
export async function fetchFullProfile(userId: string): Promise<FullProfile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, bio, birthdate, role, onboarding_done, locale')
    .eq('id', userId)
    .single();
  if (error) throw error;
  return fullProfileSchema.parse(data);
}

/** Sets `display_name` and `birthdate`; call before `completeOnboarding` (its CHECK needs both). */
export async function saveBasics(userId: string, input: BasicsInput): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ display_name: input.displayName, birthdate: input.birthdate })
    .eq('id', userId);
  if (error) throw error;
}

export async function updateProfileBasics(userId: string, input: ProfileEditInput): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ display_name: input.displayName, bio: input.bio })
    .eq('id', userId);
  if (error) throw error;
}

/** Wraps `complete_onboarding`; must run after `saveBasics`. Role is locked afterwards. */
export async function completeOnboarding(role: Role): Promise<void> {
  const { error } = await supabase.rpc('complete_onboarding', { p_role: role });
  if (error) throw error;
}

export async function fetchSeekerPrefs(userId: string): Promise<SeekerPrefsRow | null> {
  const { data, error } = await supabase
    .from('seeker_prefs')
    .select('city, budget_min, budget_max, preferred_wg_types, move_in_from')
    .eq('profile_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ? seekerPrefsRowSchema.parse(data) : null;
}

const geocodeResultSchema = z
  .object({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
  })
  .nullable();

/**
 * Resolves a city to coordinates via the `geocode-city` Edge Function (server-side Nominatim
 * call + cache, see `supabase/functions/geocode-city`). Issue #65: never throws -- a geocoding
 * miss, network error, or malformed response must not block saving search prefs, since
 * `get_discovery_feed()`'s exact-city-string fallback keeps working without a `location` point.
 */
async function geocodeCity(city: string): Promise<{ lat: number; lon: number } | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), GEOCODE_TIMEOUT_MS);
  });
  const lookup = (async () => {
    try {
      const { data, error } = await supabase.functions.invoke(GEOCODE_CITY_FUNCTION, {
        body: { city },
      });
      if (error) return null;
      return geocodeResultSchema.parse(data);
    } catch {
      // Network failure, or a response shape that doesn't even match the nullable schema above.
      return null;
    }
  })();
  try {
    return await Promise.race([lookup, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Upsert on `profile_id`; requires the caller to already be an onboarded seeker. Geocodes
 * `input.city` first (issue #65) and, when that resolves, includes a real `location` point and
 * a default `radius_km` alongside the existing fields -- that's what lets `get_discovery_feed()`
 * use its radius-matching branch instead of falling back to exact city-name string matching.
 */
export async function upsertSeekerPrefs(input: SeekerPrefsInput): Promise<void> {
  const geocoded = await geocodeCity(input.city);
  const { error } = await supabase.from('seeker_prefs').upsert({
    city: input.city,
    budget_max: input.budgetMax,
    preferred_wg_types: input.preferredWgTypes,
    move_in_from: input.moveInFrom === '' ? null : input.moveInFrom,
    // Always written: on a failed lookup, a point left over from a previous city would keep
    // radius matching around the old city while `city` says the new one.
    location: geocoded ? `SRID=4326;POINT(${geocoded.lon} ${geocoded.lat})` : null,
    ...(geocoded && { radius_km: DEFAULT_SEEKER_RADIUS_KM }),
  });
  if (error) throw error;
}

const lifestyleTagsSchema = z.array(lifestyleTagSchema);

/** Reference data; cached long by the query hook. */
export async function fetchLifestyleTags(): Promise<LifestyleTag[]> {
  const { data, error } = await supabase
    .from('lifestyle_tags')
    .select('slug, category, label_de, label_en, sort_order')
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return lifestyleTagsSchema.parse(data);
}

const tagSlugsSchema = z.array(z.object({ tag_slug: z.string() }));

export async function fetchProfileTagSlugs(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('profile_tags')
    .select('tag_slug')
    .eq('profile_id', userId);
  if (error) throw error;
  return tagSlugsSchema.parse(data).map((r) => r.tag_slug);
}

/** Replaces the caller's tags with exactly `slugs` (add missing, remove the rest). */
export async function setProfileTags(userId: string, slugs: string[]): Promise<void> {
  const current = await fetchProfileTagSlugs(userId);
  const toAdd = slugs.filter((s) => !current.includes(s));
  const toRemove = current.filter((s) => !slugs.includes(s));
  if (toAdd.length > 0) {
    const { error } = await supabase
      .from('profile_tags')
      .insert(toAdd.map((tag_slug) => ({ tag_slug })));
    if (error) throw error;
  }
  if (toRemove.length > 0) {
    const { error } = await supabase.from('profile_tags').delete().in('tag_slug', toRemove);
    if (error) throw error;
  }
}

const profilePhotosSchema = z.array(profilePhotoSchema);

export async function fetchProfilePhotos(userId: string): Promise<ProfilePhoto[]> {
  const { data, error } = await supabase
    .from('profile_photos')
    .select('id, path, position')
    .eq('profile_id', userId)
    .order('position', { ascending: true });
  if (error) throw error;
  return profilePhotosSchema.parse(data);
}

/** Signed URLs for display; both photo buckets are private (PR #27). */
export async function signPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage
    .from(PROFILE_PHOTO_BUCKET)
    .createSignedUrls(paths, PHOTO_SIGNED_URL_TTL);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const row of data ?? []) {
    if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  }
  return out;
}

export class TooManyPhotosError extends Error {
  constructor() {
    super('too_many_photos');
  }
}

function extensionOf(uri: string, fallback: string): string {
  const match = /\.([a-zA-Z0-9]+)$/.exec(uri.split('?')[0] ?? '');
  const ext = (match?.[1] ?? fallback).toLowerCase();
  return (ALLOWED_PHOTO_EXTENSIONS as readonly string[]).includes(ext) ? ext : fallback;
}

/** UUID v4 from CSPRNG bytes (no reliance on a global `crypto.randomUUID`, which Hermes lacks). */
function randomUuid(): string {
  const bytes = Crypto.getRandomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Uploads a picked photo's bytes to storage, then inserts its metadata row.
 * `fileUri` must be a local file URI (from the image picker); `mimeType` picks the extension.
 */
export async function uploadProfilePhoto(
  userId: string,
  existing: ProfilePhoto[],
  fileUri: string,
  mimeType: string,
): Promise<void> {
  if (existing.length >= MAX_PHOTOS) throw new TooManyPhotosError();
  const ext = extensionOf(fileUri, mimeType.includes('png') ? 'png' : 'jpg');
  const path = `${userId}/${randomUuid()}.${ext}`;

  const response = await fetch(fileUri);
  const blob = await response.blob();
  const { error: uploadError } = await supabase.storage
    .from(PROFILE_PHOTO_BUCKET)
    .upload(path, blob, { contentType: mimeType });
  if (uploadError) throw uploadError;

  const usedPositions = new Set(existing.map((p) => p.position));
  let position = 0;
  while (usedPositions.has(position) && position < MAX_PHOTOS) position += 1;

  const { error: insertError } = await supabase
    .from('profile_photos')
    .insert({ profile_id: userId, path, position });
  if (insertError) {
    // Best-effort cleanup so a failed metadata insert doesn't leave an orphaned object.
    await supabase.storage.from(PROFILE_PHOTO_BUCKET).remove([path]);
    throw insertError;
  }
}

/**
 * Deleting the row is enough: an `after delete` trigger on `profile_photos`
 * (`private.cleanup_profile_photo_object`, PR #27) removes the matching
 * `storage.objects` row server-side. No separate `storage.remove` call here.
 */
export async function deleteProfilePhoto(photo: ProfilePhoto): Promise<void> {
  const { error } = await supabase.from('profile_photos').delete().eq('id', photo.id);
  if (error) throw error;
}

/** Wraps `reorder_profile_photos`; `photoIds` must list every one of the caller's photo ids once. */
export async function reorderProfilePhotos(photoIds: string[]): Promise<void> {
  const { error } = await supabase.rpc('reorder_profile_photos', { p_photo_ids: photoIds });
  if (error) throw error;
}
