# API / DB contract

Generated types: `packages/shared/db-types.ts` (regenerate with `npm run db:types`).

## Tables

### `public.profiles`
One row per auth user, created automatically by trigger `on_auth_user_created` (`public.handle_new_user`, security definer).

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | = `auth.users.id`, cascades on delete |
| role | `user_role` (`seeker`\|`host`) | default `seeker`; set only via `complete_onboarding`, locked afterwards |
| display_name | text | 1-50 chars, nullable until onboarding |
| birthdate | date | nullable until onboarding; CHECK 18+; **locked once `onboarding_done = true`** (trigger `profiles_lock_birthdate`, error `42501` "birthdate is locked after onboarding"; writing the unchanged value is allowed) |
| bio | text | max 500 |
| locale | text | `de` (default) or `en` |
| onboarding_done | boolean | default false; set only via `complete_onboarding`. CHECK: true requires `birthdate` and `display_name` |
| created_at / updated_at | timestamptz | `updated_at` maintained by trigger |

RLS (authenticated only; `anon` has no access): select and update own row only (`id = auth.uid()`). No client insert (the signup trigger creates the row) and no client delete. Column grants: clients may update only `display_name`, `birthdate`, `bio`, `locale`; anything else fails with `42501`. Never expose another user's birthdate; future public views must show age only.

## Conventions for all P1 tables
- **RLS everywhere, owner-only.** No table below lets a user read another user's rows. `anon` has no access to anything. Cross-user reads (discovery) arrive in P2 as an RPC that returns city/district/PLZ and age only, never `location`, `birthdate` or email.
- **Column grants.** `id`, owner columns (`host_id`, `profile_id`/`listing_id` on photos) after insert, and `created_at`/`updated_at` are not client-writable (`42501`). Owner columns default to `auth.uid()`, so clients can omit them on insert. `id` is server-generated: read it back with `.select()`.
- **Role gate.** Writes to `seeker_prefs` need an onboarded `seeker`; inserts/updates on `listings` need an onboarded `host` (via `private.is_onboarded_as`). Not onboarded or wrong role → `42501` ("new row violates row-level security policy"). Role is locked at onboarding, so a host never owns seeker prefs.
- **Errors.** `23514` check violation, `23505` duplicate, `23503` unknown FK (e.g. tag), `23502` missing required column, `22P02` invalid enum value, `42501` not allowed.
- **Geography.** `location` columns are `extensions.geography(Point, 4326)`. Write as EWKT text `'SRID=4326;POINT(<lon> <lat>)'` (longitude first). PostgREST returns it as hex EWKB; the owner app normally doesn't need to read it back.
- **Photo paths** are storage object keys relative to the (P3) bucket: `<owner id>/<file>` with file `[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}`, max 200 chars, no `..`, no leading `/`. Profile photos: first segment = `profile_id`; listing photos: first segment = `listing_id`. Storage buckets/policies are not set up yet (P3).

## Enums
- `user_role`: `seeker` | `host`
- `wg_type`: `zweck_wg` (Zweck-WG) | `studenten_wg` | `berufstaetigen_wg` | `azubi_wg` | `gemischte_wg` (students + professionals). UI labels come from i18n (`wgType.<value>`).

### `public.lifestyle_tags` (catalog, reference data)
| Column | Type | Notes |
|---|---|---|
| slug | text PK | `^[a-z][a-z0-9_]{1,39}$`, e.g. `night_owl` |
| category | text | `habits` \| `household` \| `social` \| `diet` \| `schedule` |
| label_de / label_en | text | 1-60 chars; display labels (or use i18n key `tags.<slug>`) |
| sort_order | smallint | display order |

Seeded by migration: `non_smoker`, `smoker`, `has_pets`, `pet_friendly`, `very_tidy`, `relaxed_tidiness`, `cleaning_plan`, `night_owl`, `early_bird`, `home_office`, `cooking_together`, `wg_events`, `quiet`, `parties`, `vegetarian`, `vegan`.
RLS: `authenticated` select all; no client writes.

### `public.profile_tags`
| Column | Type | Notes |
|---|---|---|
| profile_id | uuid | FK profiles, default `auth.uid()`, cascade |
| tag_slug | text | FK lifestyle_tags |
| created_at | timestamptz | |
PK `(profile_id, tag_slug)`. RLS: select/insert/delete own rows. No update (remove + add).

```ts
await supabase.from('profile_tags').insert([{ tag_slug: 'night_owl' }, { tag_slug: 'vegan' }]);
await supabase.from('profile_tags').delete().eq('tag_slug', 'vegan');
```

### `public.profile_photos`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | server-generated |
| profile_id | uuid | FK profiles, default `auth.uid()`, cascade; path must start with `<profile_id>/` |
| path | text | see photo path rules; unique; not updatable |
| position | smallint | 0-5 (0 = main photo); unique per profile (max 6 photos) |
| created_at | timestamptz | |
RLS: select/insert/update/delete own rows. Updatable column: `position` only. To replace a photo, delete and insert.

### `public.seeker_prefs` (one row per seeker)
| Column | Type | Notes |
|---|---|---|
| profile_id | uuid PK | FK profiles, default `auth.uid()`, cascade |
| city | text | required, 1-80 chars (trimmed) |
| location | geography(Point) | optional search centre; **private**, owner-only |
| radius_km | smallint | 1-100, default 10 |
| budget_min / budget_max | integer (EUR/month, warm) | 0-10000; `budget_min <= budget_max`; `budget_max` required, `budget_min` default 0 |
| move_in_from / move_in_to | date | optional; `from <= to` when both set |
| stay_months | smallint | 1-120; null = open-ended (unbefristet) |
| preferred_wg_types | `wg_type[]` | default `{}` (= any), max 10, no nulls |
| created_at / updated_at | timestamptz | `updated_at` by trigger |
RLS: select/delete own; insert/update own **and** caller is an onboarded seeker. Save with an upsert on `profile_id` (works with or without sending `profile_id`; `profile_id` can never be changed to another user).

```ts
await supabase.from('seeker_prefs').upsert({
  profile_id: userId, city: 'Berlin', location: 'SRID=4326;POINT(13.40 52.52)',
  radius_km: 15, budget_min: 300, budget_max: 650, preferred_wg_types: ['studenten_wg'],
});
```

### `public.listings`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | server-generated |
| host_id | uuid | FK profiles, default `auth.uid()`, cascade; not updatable |
| city | text | required, 1-80 chars |
| district | text | optional, 1-80 chars (Stadtteil; this, not `location`, is what others will see) |
| plz | text | `^[0-9]{5}$` |
| location | geography(Point) | required; exact flat position, **owner-only, never exposed** |
| rent_cold / rent_warm | integer (EUR/month) | 0-10000; `rent_warm >= rent_cold` |
| room_size | numeric(5,1) m² | > 0 and <= 200 |
| furnished | boolean | default false |
| available_from | date | required |
| available_until | date | null = unbefristet; `> available_from` |
| wg_size | smallint | 2-20, total residents including the new flatmate |
| wg_type | `wg_type` | required |
| anmeldung | boolean | Anmeldung possible; default false |
| description | text | max 2000 |
| is_active | boolean | default true; hide from discovery without deleting |
| created_at / updated_at | timestamptz | `updated_at` by trigger |
RLS: select/delete own (`host_id = auth.uid()`); insert/update own **and** caller is an onboarded host. A seeker inserting gets `42501`.

### `public.listing_photos`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | server-generated |
| listing_id | uuid | FK listings, cascade; path must start with `<listing_id>/`; not updatable |
| path | text | see photo path rules; unique; not updatable |
| position | smallint | 0-9 (0 = cover); unique per listing (max 10) |
| created_at | timestamptz | |
RLS: all operations only if the parent listing belongs to the caller.

## RPCs

### `complete_onboarding(p_role user_role) returns void`
Security invoker wrapper over `private.complete_onboarding` (security definer, `search_path = ''`, in the non-exposed `private` schema); executable by `authenticated` only. Sets the caller's `role` and `onboarding_done = true`.
Call it after saving `display_name` and `birthdate`.

| Error | When |
|---|---|
| `23514` (check_violation) | `birthdate` or `display_name` still missing |
| `P0001` | onboarding already completed (role is locked) or no profile row |
| `22004` | `p_role` is null |
| `42501` | not authenticated |

```ts
await supabase.rpc('complete_onboarding', { p_role: 'seeker' });
```
Changing role after onboarding is not supported yet (needs its own RPC).

### `reorder_profile_photos(p_photo_ids uuid[]) returns void`
Security invoker (runs under the caller's RLS/grants), `authenticated` only. Sets `position` = index in the array (0-based) in one statement, so swaps work even with all slots used. The array must contain each of the caller's photo ids exactly once.

| Error | When |
|---|---|
| `22023` | missing/extra/duplicate/foreign id, null array or null element |
| `42501` | not authenticated |

```ts
await supabase.rpc('reorder_profile_photos', { p_photo_ids: [idMain, idSecond] });
```

### `reorder_listing_photos(p_listing_id uuid, p_photo_ids uuid[]) returns void`
Same for one listing's photos; the caller must own the listing (another host's listing looks empty and fails with `22023`).

```ts
await supabase.rpc('reorder_listing_photos', { p_listing_id: listingId, p_photo_ids: [cover, second] });
```

## Internal helpers (not callable over the API)
- `private.is_onboarded_as(p_role user_role) returns boolean`: security definer, used in policies; true when the caller finished onboarding with that role.
- `private.lock_birthdate_after_onboarding()`: trigger function, no grants.
- `public.set_updated_at()`: trigger function; execute revoked from `public`, `anon`, `authenticated`.

Convention: privileged (security definer) code goes in schema `private`; `public` exposes only security invoker wrappers. This keeps the Supabase security advisor clean.
