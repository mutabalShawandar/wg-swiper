/**
 * View model for one card in the Discover stack. Deliberately decoupled from DB rows (see
 * `./api.ts`'s `mapRowToCard`, which maps `get_discovery_feed` results into these). It only
 * carries data that is safe to show another user: age (never birthdate), city/district (never
 * address, PLZ or coordinates), no email.
 */

// `WgType` is the real `public.wg_type` enum (`zweck_wg`, `studenten_wg`, ...), not a
// discover-local invention: re-use the profile feature's copy (its public surface, like
// onboarding already uses) so the two can never drift apart again the way the original mock-data
// card types did.
import type { WgType } from '@/features/profile';
export type { WgType };

type CardBase = {
  id: string;
  city: string;
  district?: string;
  /** Remote photo URIs, first is the cover. Empty → placeholder. */
  photos: string[];
  /**
   * `lifestyle_tags.slug` values (see `supabase/migrations/20261204102521_lifestyle_tags.sql`).
   * There is no fixed app-side enum: the catalog is DB-driven and already carries its own
   * `label_de`/`label_en`, resolved via `@/features/profile`'s `useLifestyleTags()` at render
   * time (same pattern as `TagPicker`), not an i18n dictionary keyed by slug.
   */
  tags: string[];
};

export type SeekerCard = CardBase & {
  kind: 'seeker';
  displayName: string;
  age: number;
  bio?: string;
  /** Monthly warm rent budget in whole euros. */
  budgetMax: number;
  /** ISO date `YYYY-MM-DD`; shown as month/year only. */
  moveInFrom: string;
};

export type ListingCard = CardBase & {
  kind: 'listing';
  /**
   * The best-matching (highest compatibility score, #66) of up to 5 fitting listings the row
   * can carry (see `docs/api.md` "get_discovery_feed"); only that top one is shown on the card
   * for now (no in-card carousel yet -- see the `.agents/` entry for this branch).
   */
  rentWarm: number;
  rentCold?: number;
  /** Square metres. */
  roomSize: number;
  wgType: WgType;
  /** Number of people in the flat including the new tenant. */
  wgSize: number;
  /** ISO date `YYYY-MM-DD`; shown as month/year only. */
  availableFrom: string;
  description?: string;
};

export type DiscoverCard = SeekerCard | ListingCard;

export type SwipeDirection = 'like' | 'pass';
