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
- **RLS everywhere, owner-only.** No table below lets a user read another user's rows. `anon` has no access to anything. Cross-user reads go only through `get_discovery_feed` / `get_matches` (P2), which return city/district/PLZ, age and a coarse distance, never `location`, `birthdate` or email.
- **Column grants.** `id`, owner columns (`host_id`, `profile_id`/`listing_id` on photos) after insert, and `created_at`/`updated_at` are not client-writable (`42501`). Owner columns default to `auth.uid()`, so clients can omit them on insert. `id` is server-generated: read it back with `.select()`.
- **Role gate.** Writes to `seeker_prefs` need an onboarded `seeker`; inserts/updates on `listings` need an onboarded `host` (via `private.is_onboarded_as`). Not onboarded or wrong role → `42501` ("new row violates row-level security policy"). Role is locked at onboarding, so a host never owns seeker prefs.
- **Errors.** `23514` check violation, `23505` duplicate, `23503` unknown FK (e.g. tag), `23502` missing required column, `22P02` invalid enum value, `42501` not allowed.
- **Geography.** `location` columns are `extensions.geography(Point, 4326)`. Write as EWKT text `'SRID=4326;POINT(<lon> <lat>)'` (longitude first). PostgREST returns it as hex EWKB; the owner app normally doesn't need to read it back.
- **Photo paths** are storage object keys relative to their bucket (see "Storage (photos)" below): `<owner id>/<file>` with file `[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}`, max 200 chars, no `..`, no leading `/`. Profile photos: first segment = `profile_id`; listing photos: first segment = `listing_id`.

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
| location | geography(Point) | optional search centre; **private**, owner-only; populated by the mobile client via the `geocode-city` Edge Function (#65, see "Edge Functions" below) |
| radius_km | smallint | 1-100, default 10; set to 15 alongside `location` when geocoding succeeds (#65) |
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

## Edge Functions

### `geocode-city` (#65)
Resolves a city name to coordinates, used to populate `seeker_prefs.location`/`radius_km` (see above) so `get_discovery_feed()`'s radius/distance fit rule (`private.listing_fits_prefs`) has real points to work with instead of only ever hitting its exact-city-string fallback. Source: `supabase/functions/geocode-city`. Server-side only -- the Nominatim call happens inside the function; no key is embedded in, or needed by, client code.

**Auth.** This project's default `verify_jwt` applies (no per-function override in `supabase/config.toml`), so the gateway rejects any request without a valid JWT. On top of that, the function itself reads the already-verified JWT's `role` claim and requires `authenticated`, rejecting a request carrying only the public anon key -- otherwise anyone with the (public) anon key could spend this project's Nominatim quota without ever signing in.

**Request:** `POST { city: string }` -- 1-80 chars after trimming (same bound as the mobile `citySchema`).
**Response:** `200 { lat: number, lon: number }` on a resolved city, or `200 null` for an unknown city, any upstream failure, a per-user rate limit, or the global throttle (see "Abuse/quota controls" below). Deliberately never 5xx's for any of those -- a seeker must always be able to save city-only prefs even when geocoding isn't available right now.

**Abuse/quota controls (#67).** Nominatim's usage policy caps public use at ~1 req/s and asks callers to cache results; without limits, one scripted account (or enough concurrent callers) risks getting this project's egress IP banned. Three layers, all server-side, all fail open to a plain `null` response rather than ever blocking a save:
1. **Negative caching** -- an unknown city is cached as a miss too (`private.geocode_cache.found = false`), so a repeated/unique nonsense string only ever costs one real Nominatim lookup, never one per request. Only a genuine confirmed "no match" is cached this way; a Nominatim outage, non-2xx response, timeout, or unexpected response shape is *not* cached (it would otherwise bake a false "this city doesn't exist" into the cache for every future user).
2. **Per-user budget** (`private.geocode_calls`) -- at most 10 *uncached* lookups per signed-in user (JWT `sub`) per rolling hour; a cache hit never counts against this. The function opportunistically deletes its own stale rows so this never grows without bound.
3. **Global throttle** (`private.geocode_throttle`) -- a single-row "reserve a slot" check (`pg_try_advisory_xact_lock` plus a last-call timestamp, committed immediately so the lock is never held for the network call itself) keeps concurrent callers from exceeding Nominatim's ~1 req/s limit in aggregate, regardless of how many different users are calling at once.

| Status | Body | When |
|---|---|---|
| 200 | `{ lat, lon }` \| `null` | normal response (including a miss, upstream failure, rate limit, or throttle -- see above) |
| 400 | `{ error: 'invalid_json' }` | request body isn't valid JSON |
| 400 | `{ error: 'invalid_city' }` | `city` missing, not a string, empty, or over 80 chars |
| 401 | `{ error: 'unauthenticated' }` | caller's JWT `role` claim isn't `authenticated` |
| 405 | `{ error: 'method_not_allowed' }` | request method isn't `POST` |
| 500 | `{ error: 'db_unavailable' }` | `SUPABASE_DB_URL` isn't set in the function's environment |

```ts
const { data, error } = await supabase.functions.invoke('geocode-city', { body: { city: 'Köln' } });
// data: { lat: number, lon: number } | null (on success; `error` is set on a non-2xx response)
```

**Geocoding source.** [Nominatim](https://nominatim.org)'s public search API, restricted to Germany (`countrycodes=de`), called with a `User-Agent` header identifying this project (default `wg-swiper/0.1 (+https://github.com/mutabalShawandar/wg-swiper)`, overridable via the `GEOCODE_USER_AGENT` function secret -- no API key exists or is needed, and this value must never be a personal name/email). The outbound call has a 5s timeout (`AbortSignal.timeout`). Per Nominatim's [usage policy](https://operations.osmfoundation.org/policies/nominatim/) (max ~1 req/s, identify with a real User-Agent, cache results), every lookup checks `private.geocode_cache` first (keyed by a normalized -- trimmed, lowercased -- city name) and only calls out to Nominatim on a cache miss, subject to the per-user/global limits above, writing the result (positive or confirmed-negative) back; a repeat lookup of an already-seen city never calls Nominatim again regardless of who asks.

### `private.geocode_cache` (#65, #67)
| Column | Type | Notes |
|---|---|---|
| city | text PK | normalized (`city = lower(btrim(city))`), 1-80 chars |
| found | boolean | default `true`; `false` = a cached "Nominatim confirmed no match" (negative cache, #67) |
| lat / lon | double precision | required and bounded to `[-90, 90]` / `[-180, 180]` when `found`; both `null` when not `found` (CHECK `geocode_cache_found_shape` pins this) |
| source | text | default `'nominatim'`, 1-40 chars |
| created_at | timestamptz | |

Lives in `private`, never exposed via PostgREST (not in `api.schemas`, `supabase/config.toml`). RLS enabled with an explicit deny-all policy for `anon`/`authenticated`, and no table grant to either role -- defense in depth, since `private` schemas are already unreachable over the Data API regardless of grants. The only thing that can read or write it is the `geocode-city` function's own Postgres connection (`SUPABASE_DB_URL`, one of the project's default Edge Function secrets -- see that function's source comments), which talks to Postgres directly rather than through PostgREST and so isn't affected by the schema restriction or by RLS/grants.

### `private.geocode_calls` (#67)
| Column | Type | Notes |
|---|---|---|
| user_id | uuid | FK `profiles`, cascade; one row per *uncached* lookup attempt, not per request |
| called_at | timestamptz | |

Backs the 10-uncached-lookups-per-hour-per-user budget above. Same lockdown as `geocode_cache` (RLS, deny-all policy, zero grants). The function deletes a user's own rows older than the rolling 1-hour window before counting, so this self-prunes without a separate cleanup job.

### `private.geocode_throttle` (#67)
| Column | Type | Notes |
|---|---|---|
| id | boolean PK | CHECK `id` (i.e. must be `true`) -- together with the PK this pins the table to exactly one row |
| last_called_at | timestamptz | last time any caller actually reserved a Nominatim call slot |

Backs the global ~1 req/s throttle above. Same lockdown as the other two tables. Seeded with its one row (`id = true, last_called_at = null`) by the migration; never inserted into again, only updated.

**Mobile client (#65).** `apps/mobile/src/features/profile/api.ts`'s `upsertSeekerPrefs` -- used by both the onboarding wizard (`apps/mobile/src/features/onboarding/hooks.ts`'s `useFinishOnboarding`) and the profile-edit search-prefs card -- calls `geocode-city` with the entered city before saving. When it resolves, the upsert payload gains `location` (as `SRID=4326;POINT(<lon> <lat>)`) and `radius_km: 15` alongside the existing `city`/`budget_max`/`preferred_wg_types`/`move_in_from` fields; a miss, network error, malformed response, or a call that takes longer than 8 s (`GEOCODE_TIMEOUT_MS`) writes `location: null` (so a point left over from a previous city can never keep radius matching around the old one) and leaves `radius_km` untouched, instead of throwing, so saving city-only prefs always still works. There is one shared implementation (`upsertSeekerPrefs`), not two -- both call sites get geocoding "for free" since the onboarding hook already delegates to it.

## Storage (photos) (#26)

Two **private** buckets, `profile-photos` and `listing-photos`. Object names use the same `<owner id>/<file>` convention as `profile_photos.path`/`listing_photos.path` above (owner id = `profile_id` in `profile-photos`, `listing_id` in `listing-photos`); upload/download with `supabase.storage.from(bucket).upload(path, file)` / `.createSignedUrl(path)` / `.download(path)`, same client SDK as any Supabase Storage bucket. 5 MiB max per object, `image/jpeg` / `image/png` / `image/webp` only (bucket-level `allowed_mime_types`).

**No `upload_profile_photo`/`delete_profile_photo` RPC.** An earlier placeholder contract assumed one; this diverges deliberately, because file bytes go through the Storage API/SDK directly (an RPC cannot carry a multipart upload), governed entirely by RLS policies on `storage.objects` (not an RPC) for authorization:
- **Write** (insert/update/delete own objects): the caller must own the folder — `profile-photos`: first path segment = `auth.uid()`; `listing-photos`: first path segment must be a listing the caller hosts (`private.listing_host`). Same ownership rule as the `profile_photos`/`listing_photos` tables.
- **Read**: the owner, or any authenticated user **not blocked** with the owner in either direction (`private.is_blocked_pair`, blocks only — unlike `private.is_hidden_pair`, swipe/match history does not gate a photo read, since a match must keep seeing the other person's photos). This mirrors, but is slightly wider than, the P2 discovery/match rules: once `get_discovery_feed`/`get_matches` decided a card (and its `photo_paths`) is visible to the caller, storage enforces the one bright-line boundary P2 cares about (blocks); it does not re-check budget/location/role fit, which only ever gated whether a card *appears*, not a privacy boundary in itself.
- `anon` has no policies on either bucket (unchanged default: table grants exist, RLS blocks everything).

**Upload flow** (both bucket types): upload the file to storage first, then insert the `profile_photos`/`listing_photos` row with the same `path` (table RLS/constraints from the sections above still apply; there is no FK between the row and the storage object, same as before #26). To replace a photo, delete the row (triggers remove the object, see below) and upload+insert again.

**Cleanup on delete.** Deleting a `profile_photos`/`listing_photos` row (directly, or via `on delete cascade` from deleting the listing/profile/account) removes the matching `storage.objects` row via an `after delete` trigger (`private.cleanup_profile_photo_object` / `private.cleanup_listing_photo_object`, security definer, `set search_path = ''`, consistent with `complete_onboarding`/the P2 RPCs). **Known limitation:** this is a direct SQL delete on `storage.objects` (opted into via `storage.allow_delete_query`, which Supabase's `protect_delete` trigger otherwise blocks precisely because a raw metadata delete doesn't call the Storage API). It reliably removes the catalog row, but is not guaranteed to remove the underlying bytes from the storage backend — a follow-up (Storage API call from an edge function/cron, or a reconciliation job) would be needed for guaranteed blob removal. Not fixed here; flagged for the security review and for whoever picks up account deletion next.

**New internal helpers** (not callable over the API, used only inside the storage policies above): `private.safe_uuid(text) returns uuid` (parses or returns null, never raises), `private.is_blocked_pair(uuid, uuid) returns boolean` (blocks only, security definer), `private.listing_host(uuid) returns uuid` (bypasses `listings` RLS, security definer).

### Seed test accounts (local manual testing)
Not auto-applied by `db reset`/`supabase test db` (several existing pgTAP tests count rows globally and would break if two permanent accounts were always present). After a reset, run by hand from the repo root:
```
PGPASSWORD=postgres psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/seed/dev-accounts.sql
bash supabase/seed/upload-dev-photos.sh
```
Creates a fully onboarded seeker (`seeker.test@wg-swiper.local`) and host (`host.test@wg-swiper.local`), password `wg-swiper-local-seed-2026` for both, each with lifestyle tags and two profile photos; the host also has one listing with two listing photos. `upload-dev-photos.sh` uploads a small real placeholder JPEG to every seeded photo path (reading the API URL/service-role key from `supabase status`, nothing hardcoded) so the photos actually render — `dev-accounts.sql` alone only creates the `storage.objects` catalog rows, not real bytes.

### Bulk regional seed (local manual/demo testing, #61)
Same not-auto-applied convention as `dev-accounts.sql` above (same reason: global-row-count pgTAP tests). Apply after a reset, alongside `dev-accounts.sql`:
```
PGPASSWORD=postgres psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/seed/dev-bulk-seed-nrw.sql
```
Adds 10 host+listing pairs and 20 seeker accounts spread across 10 North Rhine-Westphalia cities (Köln, Düsseldorf, Dortmund, Essen, Bonn, Aachen, Münster, Duisburg, Bochum, Wuppertal) — real coordinates/PLZ/districts, varied budgets, lifestyle tags, and `wg_type` (cycled evenly across all 5 enum values), so a fresh account doing manual discovery testing sees real variety instead of an empty feed after one or two swipes. Each city gets one seeker with a narrow `preferred_wg_types` (may or may not match that city's own listing type — intentional, to exercise the type filter) and one with no type preference (matches by budget/distance alone, so every city has at least one guaranteed cross-match both ways). Same fixed dev-only password as `dev-accounts.sql` (`wg-swiper-local-seed-2026`); email pattern `<name>.<seeker|host>.nrw@wg-swiper.local`. No photos (these accounts exist for discovery/matching variety, not to exercise the photo pipeline — `dev-accounts.sql`'s two accounts already cover that).

Generated by `supabase/seed/generate-regional-seed.js` (do not hand-edit the `.sql` output; change the generator and re-run it). To add another region's batch later, copy its `CITIES`/`UUIDS` pattern rather than hand-writing a new file from scratch — see that script's header comment.

## Swipes, matches, blocks, reports (P2)

Decision record: `.agents/decisions/2026-12-04-discovery-cards.md`.

**Write path.** None of these tables has a client insert/update/delete grant (`42501`). All writes go through the RPCs below (security definer in `private`, invoker wrappers in `public`, `authenticated` only). Reads are owner-scoped by RLS.

### Enums
- `swipe_direction`: `like` | `pass`
- `report_reason`: `fake_profile` | `inappropriate_content` | `harassment` | `spam` | `scam` | `underage` | `other` (UI labels via i18n, e.g. `report.reason.<value>`)

### `public.swipes`
| Column | Type | Notes |
|---|---|---|
| swiper_id | uuid | FK profiles, cascade |
| target_id | uuid | FK profiles, cascade |
| direction | `swipe_direction` | |
| created_at | timestamptz | first swipe time |
PK `(swiper_id, target_id)`; CHECK no self-swipe. RLS: select **own swipes only** (`swiper_id = auth.uid()`). Nobody can see swipes made on them, so no one learns who passed on them.

### `public.matches`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_a / user_b | uuid | FK profiles, cascade; stored ordered (`user_a < user_b`), unique pair |
| created_at | timestamptz | |
| unmatched_at | timestamptz | null = active; set by `unmatch`, `block` or `report_user` |
RLS: participants select their own matches (active and ended). Created **only** by `swipe` on a mutual like. A pair can match only once: after an unmatch both likes stay, so the pair never reappears or rematches. For the list screen use `get_matches()` (gives the other person's card); the table alone only has ids.

### `public.blocks`
| Column | Type | Notes |
|---|---|---|
| blocker_id / blocked_id | uuid | FK profiles, cascade; PK pair; no self-block |
| created_at | timestamptz | |
RLS: the blocker selects their own blocks; the blocked user never sees them. A block in either direction hides both users from each other's feed and ends any active match. The blocker's `swipe` on the blocked user fails with `P0002`; the blocked user's `swipe` on the blocker behaves exactly like a swipe on someone who never liked them back (recorded, normal `23505` rules, `matched = false`), so `swipe` responses never reveal a block. Blocking also turns the blocker's own like on the blocked user into a pass, so an unblock can't revive it. Known residual: if A has not swiped B yet, B disappearing from A's feed after B blocks A is observable. For a single account it looks the same as B deactivating a listing, changing prefs or deleting the account, but a second account with the same prefs could confirm it. Accepted, because the only alternative is keeping the blocker in the blocked user's feed. (Block list with names for settings: not built yet, needs an RPC in P5.)

### `public.reports`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| reporter_id / reported_id | uuid | FK profiles, cascade; no self-report |
| reason | `report_reason` | |
| details | text | optional, trimmed, 1-1000 chars (empty → null) |
| created_at | timestamptz | |
RLS: only the reporter can read their reports. **No moderator role yet**: moderation reads reports via the dashboard / service role until a moderator role exists. Reports are deleted with either account (cascade); revisit when moderation needs retention.

### `swipe(p_target uuid, p_direction swipe_direction) returns table (matched boolean, match_id uuid)`
Records a like or pass and creates the match on a mutual like (in the same transaction, serialised per pair so two simultaneous likes always match). PostgREST returns one row in an array.
**Re-swipe rule:** a `pass` may later be upgraded to a `like` (e.g. an "undo" button); a `like` is final. Any other repeat fails with `23505`.
**If the target blocked you:** the swipe is recorded with the same rules and errors but never creates a match (`matched = false`), indistinguishable from an unanswered like. Unblocking restores nothing: blocking turned the blocker's like into a pass, so the pair only matches if the former blocker actively likes again after unblocking (pass → like) and the other side likes them too.

| Error | When |
|---|---|
| `42501` | not authenticated, or caller not onboarded |
| `22004` | target or direction null |
| `22023` | swiping yourself |
| `P0002` | target not available: unknown, not onboarded, same role, **you** blocked them, or you already have (or had) a match with them |
| `23505` | already swiped (repeat like, repeat pass, like → pass) |
| `22P02` | invalid direction value |

```ts
const { data, error } = await supabase.rpc('swipe', { p_target: profileId, p_direction: 'like' });
const { matched, match_id } = data![0];
```

### `unmatch(p_match uuid) returns void`
Ends the match for both participants (sets `unmatched_at`). Idempotent for a participant. Final (no rematch).
Errors: `42501` not authenticated; `P0002` unknown id, null, or caller is not a participant.

### `block(p_target uuid) returns void` / `unblock(p_target uuid) returns void`
`block`: any existing profile; idempotent; ends an active match. Errors: `42501`, `22004` null, `22023` self, `P0002` unknown profile.
`unblock`: removes only the caller's own block (no-op otherwise); does not restore an ended match or a like (blocking turned the blocker's like into a pass). The blocker's swipe row stays, so the blocked user doesn't reappear in the former blocker's feed; the former blocker can reappear in the other user's feed if that user never swiped them. Errors: `42501`, `22004`.

### `report_user(p_target uuid, p_reason report_reason, p_details text default null) returns uuid`
Files a report and **always blocks** the reported user too (and ends any match). Works for non-onboarded users as well. Returns the report id.
Errors: `42501`, `22004` target/reason null, `22023` self, `P0002` unknown profile, `23514` details > 1000 chars, `22P02` invalid reason.

```ts
await supabase.rpc('report_user', { p_target: profileId, p_reason: 'harassment', p_details: text });
```

### `get_discovery_feed(p_limit int default 20, p_cursor text default null)`
The swipe stack for the caller. **One card per person** (swipes target profiles):
- **Seeker** → host cards. A host appears if they are onboarded and have at least one active, unexpired listing that fits the seeker's `seeker_prefs`; the card carries up to 5 fitting listings (best-scoring first, see **Ranking** below). Without saved prefs a seeker sees every host with an active listing (no filters, no distance).
- **Host** → seeker cards. A seeker appears if they are onboarded, saved `seeker_prefs`, and those prefs fit at least one of the host's active listings. A host without an active listing gets an empty feed; seekers without prefs are not shown to hosts.
- Excluded both ways: yourself, anyone you already swiped, blocks in either direction, and anyone you have (or had) a match with. Someone who passed on you is **not** hidden (that would leak their pass).

**Fit rule** (`private.listing_fits_prefs`): listing active; available inside the move-in window (`available_from <= move_in_to` if set; `available_until` null or after `max(move_in_from, today)`); `rent_warm` between `budget_min` and `budget_max`; `wg_type` in `preferred_wg_types` (empty = any); location: within `radius_km` (coarse distance, see below) if the seeker set a search point, else same city (case-insensitive). `stay_months` is not used yet.

Returns rows:
| Column | Type | Host card (seeker caller) | Seeker card (host caller) |
|---|---|---|---|
| profile_id | uuid | host id (pass to `swipe`) | seeker id |
| role | `user_role` | `host` | `seeker` |
| display_name | text | ✓ | ✓ |
| age | int | whole years, computed | ✓ |
| bio | text \| null | ✓ | ✓ |
| tag_slugs | text[] | sorted slugs | ✓ |
| photo_paths | text[] | profile photos by position | ✓ |
| city / district / plz | text \| null | of the top-scoring listing | `city` = search city; district/plz null |
| distance_km | int \| null | to the top-scoring listing | from search point to the top-scoring one of the host's fitting listings |
| listings | jsonb \| null | array, see below | null |
| budget_min / budget_max | int \| null | null | ✓ |
| move_in_from / move_in_to | date \| null | null | ✓ |
| cursor | text | pass the **last row's** cursor as `p_cursor` for the next page | |

Generated types mark these columns non-null; treat the ones marked "| null" above as nullable (validate with zod).

Listing entry (`listings[]`):
```ts
type DiscoveryListing = {
  id: string; city: string; district: string | null; plz: string;
  rent_cold: number; rent_warm: number; room_size: number; furnished: boolean;
  available_from: string; available_until: string | null; // ISO dates
  wg_size: number; wg_type: WgType; anmeldung: boolean; description: string | null;
  distance_km: number | null; photo_paths: string[];
};
```

**Ranking (#66).** Within the eligible set that `listing_fits_prefs` already produced, cards are ordered by `private.compatibility_score(p_seeker_profile_id, p_listing_id)` descending -- a seeker-centric, weighted 0..100 fit score that re-ranks Discover; it never changes *which* rows pass the filter, only their order. See `.agents/decisions/2026-12-08-matching-score-no-external-library.md` for why this is a custom SQL function rather than an external matching library (the well-known ones, e.g. matchingR/Irving's stable-roommate algorithm, solve one-shot pairing assignment, not a ranked swipeable list). Weights (tunable, not a product promise):

| Factor | Weight | What it measures |
|---|---|---|
| Shared lifestyle tags | 30 | `profile_tags` overlap between seeker and host, capped at 4 shared tags for full credit |
| Budget margin | 25 | how comfortably `rent_warm` sits under `budget_max`, relative to the seeker's whole `budget_min..budget_max` band (not just the pass/fail the filter already does) |
| `wg_type` match quality | 20 | 1.0 exact match to `preferred_wg_types`; 0.6 seeker had no preference; 0.2 a type outside the preference (already excluded by the filter, but the score must not error on it) |
| Distance | 15 | coarse distance (see below) when the seeker has a search point; a neutral 0.5 when they don't -- null-safe, ties into #65 |
| Move-in overlap | 10 | how close `listings.available_from` is to `seeker_prefs.move_in_from`; neutral 0.5 when either side has no date |

For a host's seeker cards, the score is computed per (seeker, one of the host's fitting listings) and the **best**-scoring listing drives both the sort key and the `distance_km`/listing shown; a seeker without saved `seeker_prefs` falls back to the neutral defaults above for every factor except tag overlap. `private.compatibility_score` is internal (not directly callable by any client role) and `stable`, `set search_path = ''`.

**Paging.** Order: compatibility score descending (ties broken by `profile_id`). Keyset cursor `"<sort>:<uuid>"` (treat as opaque; `<sort>` is the inverted, integer-scaled score, not a distance). `p_limit` is clamped to 1..50 (null → 20). A malformed cursor → `22023`. Cards you swipe drop out, so re-fetching page 1 after swiping is also fine.

**Privacy guarantees (#15).** Never returned: `location` points, `birthdate`, email, `host_id`, or any coordinates. `distance_km` is computed between points snapped to a ~2 km grid (0.03° lon × 0.02° lat, about 2.0 × 2.2 km in Germany) and rounded **up** to whole km with a minimum of 3 (show `3` as "< 3 km"). The caller can't pass a point or radius: the feed uses only their own stored prefs/listings. **Realistic precision:** someone who keeps moving their own search point and re-querying can find at most the ~2 × 2.2 km grid cell (about 4-5 km²) of a listing, never its position; in dense cities that is coarser than the district shown anyway, in rural areas it can narrow things to a village or a few streets. Rate limits on location changes and feed calls (P6) will make such probing slower. The same applies to a seeker's search point seen from the host side.

Errors: `42501` not authenticated or not onboarded; `22023` invalid cursor.

```ts
const { data } = await supabase.rpc('get_discovery_feed', { p_limit: 20, p_cursor: last?.cursor ?? null });
```

### `get_matches() returns table (match_id uuid, matched_at timestamptz, profile_id uuid, role user_role, display_name text, age int, bio text, tag_slugs text[], photo_paths text[])`
The caller's **active** matches, newest first, with the other person's card (same privacy rules; no location, distance, birthdate or email). Errors: `42501` not authenticated.

**Mobile client (#42).** `apps/mobile/src/features/discover` (`useDiscoverFeed`/`useSwipe`, `api.ts`, `schema.ts`) wires the Discover screen to the two RPCs above, replacing the earlier mock-data placeholder from #13. A few mapping notes for anyone touching the contract later:
- `listings` has no `title` column (there isn't one in `public.listings`); the mobile card's heading is synthesized client-side from `wg_type` + place instead. Only the **best-matching** (highest `compatibility_score`, #66; previously nearest) of up to 5 listings on a host card is shown for now (no in-card carousel).
- `tag_slugs` labels come from the `lifestyle_tags` catalog (`label_de`/`label_en`, fetched once via `@/features/profile`'s `useLifestyleTags()`), not an app-side i18n dictionary -- the mock-data card types had invented their own fixed tag/`wg_type` enums that didn't match the real ones (`WG_TYPES` in `@/features/profile`), which is also now fixed.
- Only each card's **cover photo** is signed (a host card's cover is its best-matching listing's own `listing-photos`, not the host's `profile-photos` selfie; no fallback between the two if the listing has none yet -- the card just shows the placeholder).
- Pagination: `p_cursor` from the last row of a page is kept as a TanStack Query `useInfiniteQuery` page param; the client fetches the next page once 3 or fewer cards remain in the deck, not only once it's empty.

## Chat (messages) (#34)

Minimal chat MVP DB side. **No realtime** tonight: the client polls (e.g. `GROUP BY match_id` on `get_matches()`'s ids, or poll each open conversation with `created_at > <last seen>`); realtime subscriptions are a later task.

**Write path.** Unlike swipes/matches/blocks, `messages` uses a **direct authenticated insert under RLS**, not a security-definer RPC: sending a message isn't a privileged cross-cutting operation (it only ever touches the sender's own row, same as a profile-photo upload — see `docs/api.md` "Storage (photos)"/#27), so there is nothing an RPC would add beyond what a `with check` can express. This matches tonight's storage work for the same reason, and keeps the pattern consistent with "RPC only when a write needs to touch rows the client has no business writing directly" (swipe/unmatch/block all mutate the *other* party's visibility too; a message insert never does).

### `public.messages`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | server-generated |
| match_id | uuid | FK `matches`, cascade |
| sender_id | uuid | FK `profiles`, cascade; defaults to `auth.uid()`, so omit it on insert |
| body | text | 1-2000 chars; CHECK rejects empty/too-long **and** whitespace-only (so padding can't smuggle a longer raw body past the length check or an empty-looking message past the non-blank check) |
| created_at | timestamptz | ordering; not client-writable |

No update or delete grant at all: messages are immutable and undeletable in this MVP (edit/delete is a later feature, not in scope for #34).

**RLS.**
- **Select:** either participant of the referenced match (`auth.uid() in (matches.user_a, matches.user_b)`) can read **all** messages for that match, regardless of `unmatched_at`. History stays visible after an unmatch or a block — see "Unmatch/block and messaging" below.
- **Insert:** requires `sender_id = auth.uid()` **and** the match exists, has the caller as a participant, **and** `unmatched_at is null` (still active). Column grant is `insert (match_id, sender_id, body)`; `id`/`created_at` are server-generated and not client-writable.

### Unmatch/block and messaging
P2's `matches` table (`.agents/decisions/2026-12-04-discovery-cards.md`, `docs/api.md` "Swipes, matches, blocks, reports") has exactly one "gone" state: `unmatched_at` set, written identically by `unmatch()`, `block()` and `report_user()` (via `apply_block`). There is no separate soft-delete or blocked flag — a blocked match *is* an unmatched match. Because of that, the messages insert policy's single condition `unmatched_at is null` already covers both cases: once either side unmatches or blocks the other, **neither** participant can send a new message through that match id again (a stale match id never lets messaging continue, by either party).

**History after unmatch/block stays readable (deliberate default):** the select policy does not check `unmatched_at`, so both participants can still read everything already sent, the same way most chat apps keep history after unfriending/unmatching and only cut off new messages. There is no existing product decision to the contrary; this is consistent with the precedent P3 already set for profile/listing photos (`private.is_blocked_pair`'s comment in `20261205014704_storage_buckets_policies.sql`: "a match must keep seeing the other person's photos"). The messages already belong to both participants' own read history, so retroactively hiding them would be a product/mobile-UI choice (e.g. "archive" a blocked conversation client-side), not an RLS concern — flagged as a possible follow-up, not built here.

### Client usage
```ts
// Send (direct insert; sender_id defaults to auth.uid(), omit it):
const { data, error } = await supabase
  .from('messages')
  .insert({ match_id, body })
  .select()
  .single();

// Poll a conversation (ascending, paginate with .gt('created_at', lastSeenIso) or range()):
const { data, error } = await supabase
  .from('messages')
  .select('id, sender_id, body, created_at')
  .eq('match_id', match_id)
  .order('created_at', { ascending: true });
```

Errors: `42501` not a participant, match not found/unknown id, match no longer active (unmatched or blocked by either side), or trying to set another user's `sender_id`; `23514` empty, whitespace-only, or over 2000 chars; `23503` unknown `match_id` (FK). There is no dedicated "send" RPC error table because there is no RPC — all of the above surface as ordinary PostgREST insert errors on `messages`.

**Mobile client (#35).** `apps/mobile/src/features/chat` and `.../matches` implement the above: `ThreadScreen` polls `useMessages` (plain `select`, `MESSAGE_POLL_INTERVAL_MS` = 4s, stops on unmount — no realtime yet, matching "No realtime tonight" above) and sends through `useSendMessage` → `sendMessage()` (plain `insert`, `sender_id` omitted). The matches list only ever surfaces active matches (`get_matches()` already filters `unmatched_at is null`) and the client never sends `sender_id`, so in practice the only reachable `42501` on insert is the match ending (unmatch or block by either side) while the thread screen is open — a race, not a bug. `apps/mobile/src/features/chat/errors.ts` maps that one case to a specific `chat.errors.matchEnded` string instead of the generic `chat.sendError`; every other insert error still falls back to the generic message, since they shouldn't be reachable through normal navigation and a wrong specific message would be worse than a generic one.

## Consent (#22)

GDPR Art. 7(1) proof of consent: which document, which version, when, and how, per user. Append-only; writes go through `record_consent()`, never a direct insert.

### `public.legal_documents`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| kind | `consent_document_kind` (`terms`\|`privacy`\|`age_18_plus`) | |
| version | int | > 0 |
| published_at | timestamptz | |

Append-only version history, `unique (kind, version)`. "Current" version per kind = `max(version)`; publishing a new version is a migration that inserts a new row (never edits an existing one) — do that together with updated DE/EN text in the mobile app's i18n, since the text itself lives client-side, not in this table. Seeded today: `terms` v1, `privacy` v1, `age_18_plus` v1. RLS: `authenticated` select all (read-only, no write grant); `anon` has none, same as every other table — the sign-up screen (unauthenticated) shows static copy that must match the seeded version.

### `public.user_consents`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid | FK `auth.users`, **no `on delete cascade`** — see "Retention" below |
| document_kind | `consent_document_kind` | FK `(document_kind, document_version)` → `legal_documents (kind, version)`, so a client can never consent to an unpublished version |
| document_version | int | |
| consented_at | timestamptz | |
| method | `consent_method` (`signup_checkbox`\|`reconsent_checkbox`) | |

Append-only audit log: a re-consent after a version bump inserts a new row, it never overwrites or deletes the old one. RLS: `authenticated` select own rows only (`user_id = auth.uid()`); no insert/update/delete grant at all — the only way to add a row is `record_consent()`.

**Retention.** `user_id` has no `on delete cascade`, on purpose: consent rows are the evidence required by GDPR Art. 7(1) and typically must be retained for a statutory/limitation period even after the account that gave them is deleted. There is no account-deletion feature yet (out of scope for #22); with the default (no `ON DELETE` action) Postgres currently just refuses to delete an `auth.users` row while consent rows reference it (pgTAP test: "deleting a user with consent history is blocked"). Whoever builds account deletion must not work around this by cascading or pre-deleting these rows — it must retain them (e.g. keep this table keyed on a durable id, or move the matching rows to a separate retained/anonymised archive) for as long as legally required, then run its own time-based purge once that period has passed.

### `record_consent(p_terms_version int, p_privacy_version int, p_method consent_method default 'signup_checkbox') returns void`
Security invoker wrapper over `private.record_consent` (security definer, `search_path = ''`). Records the caller's consent to the given terms/privacy versions **and** to the current `age_18_plus` version (the 18+ checkbox has no separate text to version against, so it rides on the same consent event — no separate parameter). Rejects a version that isn't the current published one for that kind with `P0004` ("…out of date, refresh and re-consent"), so a client holding a stale cached version number can never record consent to text the user didn't actually see. Errors: `42501` not authenticated; `22004` missing argument; `P0004` stale/unknown version.
```ts
await supabase.rpc('record_consent', { p_terms_version: 1, p_privacy_version: 1, p_method: 'signup_checkbox' });
```

### `get_consent_status() returns table (kind consent_document_kind, current_version int, consented_version int, needs_consent boolean)`
Security invoker (both tables it reads are already scoped to the caller by grants/RLS, so no definer is needed). One row per document kind; `needs_consent` is true when `consented_version` is null (never consented) or lower than `current_version` (a version was published since). The mobile guard calls this right after sign-in/sign-up and blocks the app on a dedicated consent screen while any row has `needs_consent = true`.
```ts
const { data } = await supabase.rpc('get_consent_status');
// data.some(d => d.needs_consent) → show the consent screen before anything else
```

**Mobile client (#22).** `apps/mobile/src/features/auth` calls `record_consent` right after sign-up succeeds with a session (email without confirmation required, and both social flows) using the three checkboxes already on `SignUpScreen`. The session guard (`useAuthStatus`) adds a `needsConsent` status, checked via `get_consent_status`, ahead of `needsOnboarding`/`ready` — this also covers the email-confirmation flow (no session exists right after `signUp()`, so consent can't be recorded then; the guard records it once a session does exist, on next sign-in) and the version-bump case for already-onboarded users. `app/consent.tsx` reuses the sign-up screen's consent copy/checkboxes to call `record_consent` again with `method: 'reconsent_checkbox'`.

## Internal helpers (not callable over the API)
- `private.is_onboarded_as(p_role user_role) returns boolean`: security definer, used in policies; true when the caller finished onboarding with that role.
- `private.lock_birthdate_after_onboarding()`: trigger function, no grants.
- `public.set_updated_at()`: trigger function; execute revoked from `public`, `anon`, `authenticated`.
- P2, no grants at all (only the definer RPCs use them): `private.lock_pair(uuid, uuid)` (per-pair advisory lock), `private.apply_block(uuid, uuid)`, `private.coarse_distance_m(geography, geography)`, `private.distance_bucket_km(double precision)`, `private.listing_fits_prefs(listings, seeker_prefs)`, `private.is_hidden_pair(uuid, uuid)`, `private.age_years(date)`.
- P3/#26, used inside the `storage.objects` RLS policies, granted to `authenticated` (policies run as the querying role, not the function owner): `private.safe_uuid(text) returns uuid`, `private.is_blocked_pair(uuid, uuid) returns boolean` (security definer), `private.listing_host(uuid) returns uuid` (security definer). No grants at all (only the cleanup triggers use them): `private.cleanup_profile_photo_object()`, `private.cleanup_listing_photo_object()` (both trigger functions, security definer).

Convention: privileged (security definer) code goes in schema `private`; `public` exposes only security invoker wrappers. This keeps the Supabase security advisor clean.
