---
title: Real geocoding for seeker search prefs (Nominatim edge function + cache)
type: feature
branch: feat/real-geocoding
pr: <filled in by the orchestrator when opened>
status: done
date: 2026-12-08
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
Closes #65. Before this, no real seeker ever got `seeker_prefs.location` set (the mobile app only ever sent a plain `city` string), so `get_discovery_feed()`'s radius/distance branch (`private.listing_fits_prefs`) was dead code -- every match used the exact-city-name string fallback.

- `supabase/migrations/20261208004312_geocode_cache.sql` -- new `private.geocode_cache` table (`city` PK, `lat`, `lon`, `source`, `created_at`). RLS enabled with an explicit deny-all policy for `anon`/`authenticated`, plus `revoke all` from both (belt and suspenders -- `private` is already outside PostgREST's exposed schemas, `supabase/config.toml`'s `api.schemas`). Only reachable from the edge function's direct Postgres connection.
- `supabase/functions/geocode-city/index.ts` -- new Edge Function. `POST { city }` → `{ lat, lon } | null`. Checks the cache first, calls Nominatim's public search API (`countrycodes=de`, generic `User-Agent`) on a miss, writes the result back to the cache, never throws/5xx's for a geocoding miss (only for a malformed request or missing server config). Requires the caller's JWT `role` claim to be `authenticated` (rejects anon-key-only requests), on top of this project's default `verify_jwt`. Talks to Postgres directly via `SUPABASE_DB_URL` (a default Edge Function secret) rather than supabase-js/PostgREST, since `private` isn't an exposed schema.
- `apps/mobile/src/features/profile/api.ts` -- `upsertSeekerPrefs` now geocodes `input.city` first and, when that resolves, adds `location` (`SRID=4326;POINT(<lon> <lat>)`) and `radius_km: 15` to the upsert payload. New internal `geocodeCity()` helper (not exported) wraps `supabase.functions.invoke('geocode-city', ...)` with a zod-validated nullable result and a catch-all that returns `null` on any failure.
- `apps/mobile/src/features/profile/constants.ts` -- `GEOCODE_CITY_FUNCTION`, `DEFAULT_SEEKER_RADIUS_KM` (15).
- `apps/mobile/src/features/onboarding/hooks.ts` -- no logic change; `useFinishOnboarding` already calls the shared `upsertSeekerPrefs`, so it gets geocoding automatically. Added a comment pointing at the shared implementation (see "Decisions" below for why there's only one implementation, not two, even though the issue names both files as call sites).
- `docs/api.md` -- new "Edge Functions" section (`geocode-city` contract + `private.geocode_cache`), plus a "Mobile client (#65)" note on the contract both call sites share, and an inline note on `seeker_prefs.location`/`radius_km`.
- Tests:
  - `supabase/tests/geocode_cache.test.sql` (11 pgTAP assertions): RLS enabled, explicit policy exists, zero table privileges for `anon`/`authenticated`, the owner/service-role insert+upsert shape the edge function uses, the `city` normalization/lat/lon bound CHECKs, and that `anon`/`authenticated` get `42501` trying to select it directly.
  - `supabase/tests/schema_guards.test.sql` widened: the RLS-enabled/has-policy/anon-no-privileges guards now cover `private` schema tables too, not just `public` (this is the first table ever added to `private`) -- plan count bumped 5 → 6 for the new "anon has no table privileges in private" assertion.
  - `apps/mobile/__tests__/geocoding.test.ts` (6 Jest tests): success path includes `location`/`radius_km`; a miss, a function error, a rejected `invoke()` call, and a malformed response shape all omit those two fields *without throwing*; a real `seeker_prefs` upsert error (unrelated to geocoding) still propagates.
  - `apps/mobile/__tests__/setup/supabaseMock.ts`: added `supabase.functions.invoke` (defaults to a geocoding miss, `{ data: null, error: null }`) and a `setFunctionResult(name, result)` helper, reset in `resetSupabaseMock()`. Needed because the existing `onboarding.test.tsx` end-to-end wizard test exercises the real `upsertSeekerPrefs`, which now calls `supabase.functions.invoke`.

## How to use it
```ts
// Direct call (rarely needed outside upsertSeekerPrefs):
const { data, error } = await supabase.functions.invoke('geocode-city', { body: { city: 'Köln' } });
// data: { lat: number, lon: number } | null

// What actually matters for other code: upsertSeekerPrefs already does this.
import { upsertSeekerPrefs } from '@/features/profile';
await upsertSeekerPrefs({ city, budgetMax, preferredWgTypes, moveInFrom });
// -> upserts location + radius_km too, automatically, when the city resolves.
```
Local dev: the function is served by the already-running edge runtime container (`supabase/functions/geocode-city`), picked up automatically on `supabase start` from the main checkout -- nothing extra to configure. `SUPABASE_DB_URL` is one of the platform's default secrets, present both locally and once deployed, per Supabase's docs.

## Decisions and why
- **One shared implementation, not two.** The issue names both `onboarding/hooks.ts` (`useFinishOnboarding`) and `profile/api.ts` (`upsertSeekerPrefs`) as places to wire this up. `useFinishOnboarding` already calls `upsertSeekerPrefs` for its seeker-prefs write, so putting the geocoding call inside `upsertSeekerPrefs` itself covers both call sites with one implementation instead of duplicating the geocode-then-build-payload logic. Left a comment in `hooks.ts` pointing at this so a future reader doesn't go looking for geocoding logic there and wonder why it's missing.
- **Geocode on every save, not only "when the city changed".** The issue's wording ("call the edge function when the city changes") suggested diffing old vs. new city client-side. Skipped that: the DB-side cache already makes a repeat lookup of the same city a cheap cache hit (one indexed `select`, no Nominatim call), so there's no real cost to always attempting geocoding on save, and it avoids plumbing "was this field touched" through two different UI components (a multi-step wizard vs. a profile-edit card) with different state-tracking patterns.
- **`private.geocode_cache` reached via a direct Postgres connection, not supabase-js.** `private` is deliberately not in `api.schemas` (`supabase/config.toml`), so PostgREST (and therefore `.schema('private')` in supabase-js, even with the service-role key) can't reach it regardless of grants -- schema exposure is independent of RLS/role. The function instead connects straight to Postgres via `SUPABASE_DB_URL` (`npm:postgres` driver), which is the documented pattern for an Edge Function that needs a table outside PostgREST's exposed schemas.
- **Explicit `role: authenticated` check inside the function, beyond the default `verify_jwt`.** The gateway's default JWT verification accepts *any* validly-signed JWT, including the public anon key itself (which is a real, if low-privilege, JWT). Without an extra check, anyone holding the anon key -- not just a signed-in user -- could spend this project's Nominatim rate-limit budget. The function decodes the (already gateway-verified) token's `role` claim and rejects anything but `authenticated`.
- **`private.geocode_cache` still gets RLS + an explicit deny-all policy even though it has zero grants.** Table grants alone already block `anon`/`authenticated`, but CLAUDE.md's "every table has RLS with explicit policies" isn't scoped to only the schemas PostgREST exposes, so this follows that literally as defense in depth (and `schema_guards.test.sql` now asserts it schema-wide, not just for `public`).
- **Default radius 15 km, applied only alongside a resolved `location`.** Matches the issue's own proposal. Left `radius_km` at its existing column default (10) when geocoding fails, rather than inventing a separate "no-location default" -- there's no radius-based matching to apply it to in that case anyway (the string-match fallback ignores `radius_km` entirely).

## Contracts other agents depend on
- Edge Function `geocode-city`: `POST { city: string }` → `200 { lat: number, lon: number } | 200 null`; error bodies `{ error: 'invalid_json' | 'invalid_city' | 'unauthenticated' | 'method_not_allowed' | 'db_unavailable' }` at 400/400/401/405/500 respectively. Full table in `docs/api.md` → "Edge Functions" → `geocode-city`.
- `seeker_prefs` upsert payload: unchanged columns (`city`, `budget_max`, `preferred_wg_types`, `move_in_from`) plus, only when geocoding succeeds, `location` (WKT `SRID=4326;POINT(<lon> <lat>)`) and `radius_km` (15). No schema/RLS/grant change to `public.seeker_prefs` itself -- `location`/`radius_km` were already client-writable columns (#14), just never populated by any real caller until now.
- `private.geocode_cache` is internal to the `geocode-city` function; nothing else should read/write it directly (and nothing else *can*, over the Data API).
- Mobile: `GEOCODE_CITY_FUNCTION`, `DEFAULT_SEEKER_RADIUS_KM` exported from `apps/mobile/src/features/profile/constants.ts`. `supabaseMock.ts`'s new `setFunctionResult(name, result)` helper is available to any future test exercising `supabase.functions.invoke`.

## Not done / known gaps / unverified
- **The edge function was never live-invoked end to end from this worktree.** `supabase start`/`db reset`/`test db`/`db lint` were all run successfully from this worktree against the shared local stack (per the no-containers-from-a-worktree rule), and the new migration + pgTAP tests pass (460/460 total). But the edge runtime container was started from the **main checkout** and mounts *that* checkout's `supabase/functions` directory -- not this worktree's -- so a live `curl`/`supabase.functions.invoke` call against the running stack returned "Function not found" for a function that only exists in this worktree. Running `supabase functions serve` from the worktree to test it directly was deliberately avoided (it starts its own container, which the worktree rules reserve for the main checkout). **The orchestrator should smoke-test the function once this branch (or its merge) lands in the main checkout** -- e.g. `curl -X POST http://127.0.0.1:54321/functions/v1/geocode-city -H "Authorization: Bearer <a real user access token>" -H "Content-Type: application/json" -d '{"city":"Köln"}'` and confirm a non-null `{lat, lon}` comes back (needs outbound internet access to `nominatim.openstreetmap.org`), then confirm a second call for the same city hits the cache (check `private.geocode_cache` directly, or that it's fast / doesn't need network).
- The `postgres` (porsager) npm driver version pinned in the function (`npm:postgres@3.4.4`) was chosen from general knowledge of the package, not verified against the registry from this environment -- worth a quick check that it resolves when the function first actually runs.
- `SUPABASE_DB_URL` being available as a default secret for a deployed (Supabase Cloud) function, not just local dev, is stated from documentation knowledge, not verified against this project's actual cloud project -- flag this if the function 500s with `db_unavailable` after a cloud deploy.
- No rate-limiting beyond Nominatim's own policy + the cache: a user who keeps changing their search city rapidly could still drive multiple distinct Nominatim calls (each a cache miss). Out of scope for #65; a broader API rate-limit epic is already tracked (P6 in `docs/api.md`'s discovery-feed privacy notes).
- The mobile UI itself is unchanged (still only a city text field, no map/pin picker, no visible radius control) -- this was deliberately payload-only wiring per the issue's scope; `radius_km` is set but never surfaced for the user to adjust.
- Did not add a DE/EN string anywhere: no new user-visible text was introduced (geocoding is invisible to the seeker; failures are silent by design, matching "must not block saving").

## Notes for other agents
- If you need another Edge Function that must touch a `private`-schema table: copy this one's pattern (direct Postgres connection via `SUPABASE_DB_URL`, not supabase-js/`.schema()`) rather than trying to expose the schema via PostgREST, which would defeat the point of keeping it out of `api.schemas`.
- `private.geocode_cache` is the first table ever added to the `private` schema in this repo; `schema_guards.test.sql` now enforces RLS/policy/anon-privilege invariants there too, same as `public` -- any future `private` table should already be covered by those guards without extra test-writing, just keep the invariants true.
- The matching-score-engine branch (parallel session) should be unaffected: this task touched `supabase/migrations` (new file only), `supabase/functions` (new dir), `supabase/tests` (new file + widened `schema_guards.test.sql`), and `apps/mobile/src/features/{profile,onboarding}` + its test setup -- no shared root files, no `docs/PLAN.md`/`PROGRESS.md`/`INDEX.md` edits.
