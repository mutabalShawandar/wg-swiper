/**
 * Photo storage contract from issue #26 / `feat/db-storage-photos` (PR #27, not yet merged to
 * `main` as of this writing, but confirmed via its `docs/api.md` diff — see the `.agents` entry
 * for this task). Private bucket; no upload/delete RPC — the client calls the Storage SDK
 * directly (`upload` / `createSignedUrl(s)` / `remove`), authorized entirely by `storage.objects`
 * RLS. Deleting a `profile_photos` row cascades to its storage object via a server-side trigger
 * (`private.cleanup_profile_photo_object`), so the client never calls `storage.remove` itself
 * except to roll back a photo it just uploaded when the metadata insert then fails.
 */
export const PROFILE_PHOTO_BUCKET = 'profile-photos';

/** Matches the `profile_photos.path` CHECK in `supabase/migrations/20261204102532_profile_photos.sql`. */
export const MAX_PHOTOS = 6;

/** Signed URL lifetime for displaying a private photo (seconds). */
export const PHOTO_SIGNED_URL_TTL = 3600;

/** Must stay inside the bucket's `allowed_mime_types` (PR #27): jpeg, png, webp only — no gif/heic. */
export const ALLOWED_PHOTO_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;

/** `wg_type` enum values (`docs/api.md`); UI labels come from i18n `wgType.<value>`. */
export const WG_TYPES = [
  'zweck_wg',
  'studenten_wg',
  'berufstaetigen_wg',
  'azubi_wg',
  'gemischte_wg',
] as const;
export type WgType = (typeof WG_TYPES)[number];
