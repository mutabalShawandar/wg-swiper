import { supabase } from '@/lib/supabase';
import type { WgType } from '@/features/profile';
import {
  discoveryRowsSchema,
  swipeResultsSchema,
  type DiscoveryRow,
  type SwipeResult,
} from './schema';
import type { DiscoverCard, SwipeDirection } from './types';

/** Clamped server-side to 1..50 (default 20); see `docs/api.md` "get_discovery_feed". */
export const FEED_PAGE_SIZE = 20;

export type DiscoveryPage = {
  rows: DiscoveryRow[];
  /** Cursor for the next page, or `null` once this page came back short (no more candidates). */
  nextCursor: string | null;
};

export async function fetchDiscoveryPage(cursor: string | null): Promise<DiscoveryPage> {
  const { data, error } = await supabase.rpc('get_discovery_feed', {
    p_limit: FEED_PAGE_SIZE,
    p_cursor: cursor,
  });
  if (error) throw error;
  const rows = discoveryRowsSchema.parse(data);
  const last = rows.at(-1);
  // A short page (fewer rows than requested) means there is nothing left to page to; a full page
  // might still be the last one, but that's only found out by asking again, same as `get_matches`
  // style keyset paging elsewhere in this repo.
  const nextCursor = last && rows.length === FEED_PAGE_SIZE ? last.cursor : null;
  return { rows, nextCursor };
}

export async function swipeProfile(params: {
  targetId: string;
  direction: SwipeDirection;
}): Promise<SwipeResult> {
  const { data, error } = await supabase.rpc('swipe', {
    p_target: params.targetId,
    p_direction: params.direction,
  });
  if (error) throw error;
  const [result] = swipeResultsSchema.parse(data);
  if (!result) throw new Error('swipe() returned no row');
  return result;
}

export type PhotoBucket = 'profile-photos' | 'listing-photos';

/** Signs storage paths for one private bucket. Unresolvable paths are simply absent from the
 * returned map (the `Photo` UI component already falls back to a placeholder for those). */
export async function signPhotoUrls(
  bucket: PhotoBucket,
  paths: string[],
): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const row of data ?? []) {
    if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  }
  return out;
}

/**
 * The raw storage path for a row's cover photo, and which bucket it lives in. Only the cover is
 * ever shown (`DiscoverCardView` only renders `card.photos[0]`), so only it needs signing.
 *
 * Deliberately **not** mixed per card: a host card's cover always comes from its best-matching
 * (highest compatibility score, #66) listing's own `listing-photos` (the room, which is what a
 * seeker is actually browsing), never a fallback to the host's own `profile-photos` selfie -- if
 * that listing has no photos yet, the card just shows the placeholder. See the `.agents/` entry
 * for this branch.
 */
export function coverPhotoRef(row: DiscoveryRow): { bucket: PhotoBucket; path: string } | null {
  if (row.role === 'host') {
    const path = row.listings?.[0]?.photo_paths[0];
    return path ? { bucket: 'listing-photos', path } : null;
  }
  const path = row.photo_paths[0];
  return path ? { bucket: 'profile-photos', path } : null;
}

/** Maps one validated feed row to the screen's view model. `photoUrl` is the already-signed URL
 * for `coverPhotoRef(row)`, or `undefined` while it's still loading / failed to sign. */
export function mapRowToCard(row: DiscoveryRow, photoUrl: string | undefined): DiscoverCard {
  const photos = photoUrl ? [photoUrl] : [];
  if (row.role === 'seeker') {
    return {
      kind: 'seeker',
      id: row.profile_id,
      city: row.city ?? '',
      district: row.district ?? undefined,
      photos,
      tags: row.tag_slugs,
      displayName: row.display_name,
      age: row.age,
      bio: row.bio ?? undefined,
      budgetMax: row.budget_max ?? 0,
      moveInFrom: row.move_in_from ?? '',
    };
  }

  const primary = row.listings?.[0];
  return {
    kind: 'listing',
    id: row.profile_id,
    city: row.city ?? '',
    district: row.district ?? undefined,
    photos,
    tags: row.tag_slugs,
    // `wg_type` is validated as a bare string in `schema.ts` (see its comment); cast here rather
    // than widening the view-model type, since every real row value is one of `WG_TYPES`.
    wgType: (primary?.wg_type ?? 'gemischte_wg') as WgType,
    rentWarm: primary?.rent_warm ?? 0,
    rentCold: primary?.rent_cold ?? undefined,
    roomSize: primary?.room_size ?? 0,
    wgSize: primary?.wg_size ?? 0,
    availableFrom: primary?.available_from ?? '',
    description: primary?.description ?? undefined,
  };
}
