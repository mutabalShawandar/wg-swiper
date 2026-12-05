import { z } from 'zod';

/**
 * One listing inside a host card's `listings` array (`get_discovery_feed`, see
 * `supabase/migrations/20261204115500_discovery_feed.sql` and `docs/api.md` "get_discovery_feed").
 * `z.coerce.number()` on numeric fields is defensive: `room_size` is a Postgres `numeric` built
 * into the row via `jsonb_build_object`, which some drivers/JSON codecs can round-trip as a
 * string rather than a JSON number.
 */
export const discoveryListingSchema = z.object({
  id: z.string().uuid(),
  city: z.string(),
  district: z.string().nullable(),
  plz: z.string().nullable(),
  rent_cold: z.coerce.number(),
  rent_warm: z.coerce.number(),
  room_size: z.coerce.number(),
  furnished: z.boolean(),
  available_from: z.string(),
  available_until: z.string().nullable(),
  wg_size: z.coerce.number(),
  // `public.wg_type` (see `supabase/migrations/20261204102508_wg_type_and_role_helper.sql`); kept
  // as a bare string here (validated against the real enum only where it's consumed, via
  // `@/features/profile`'s `WG_TYPES`) so an added enum value can't fail parsing of the whole feed.
  wg_type: z.string(),
  anmeldung: z.boolean(),
  description: z.string().nullable(),
  distance_km: z.coerce.number().nullable(),
  photo_paths: z.array(z.string()),
});

/**
 * One row of `get_discovery_feed()`: either a host card (seeker caller, `role: 'host'`) or a
 * seeker card (host caller, `role: 'seeker'`) -- see `docs/api.md` "get_discovery_feed" for which
 * columns apply to which. `cursor` is opaque; pass the last row's value back as `p_cursor`.
 */
export const discoveryRowSchema = z.object({
  profile_id: z.string().uuid(),
  role: z.enum(['seeker', 'host']),
  display_name: z.string(),
  age: z.coerce.number(),
  bio: z.string().nullable(),
  tag_slugs: z.array(z.string()),
  photo_paths: z.array(z.string()),
  city: z.string().nullable(),
  district: z.string().nullable(),
  plz: z.string().nullable(),
  distance_km: z.coerce.number().nullable(),
  listings: z.array(discoveryListingSchema).nullable(),
  budget_min: z.coerce.number().nullable(),
  budget_max: z.coerce.number().nullable(),
  move_in_from: z.string().nullable(),
  move_in_to: z.string().nullable(),
  cursor: z.string(),
});

export const discoveryRowsSchema = z.array(discoveryRowSchema);

export type DiscoveryRow = z.infer<typeof discoveryRowSchema>;
export type DiscoveryListing = z.infer<typeof discoveryListingSchema>;

/** PostgREST returns one row for `swipe()`'s single `returns table (...)` result. */
export const swipeResultSchema = z.object({
  matched: z.boolean(),
  match_id: z.string().uuid().nullable(),
});

export const swipeResultsSchema = z.array(swipeResultSchema);

export type SwipeResult = z.infer<typeof swipeResultSchema>;
