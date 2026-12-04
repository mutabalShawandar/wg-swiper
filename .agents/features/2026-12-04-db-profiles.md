---
title: P1 DB schema – profile photos, lifestyle tags, seeker prefs, listings (+ birthdate lock)
type: feature
branch: feat/db-profiles
pr: <filled in PR description>
status: done
date: 2026-12-04
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
Migrations in `supabase/migrations/` (all new, forward-only):
- `20261204102443_lock_birthdate_after_onboarding.sql` (issue #6): trigger `profiles_lock_birthdate` -> `private.lock_birthdate_after_onboarding()`; execute on `public.set_updated_at()` revoked from public/anon/authenticated.
- `20261204102508_wg_type_and_role_helper.sql`: enum `wg_type`, security definer `private.is_onboarded_as(user_role)` used by policies.
- `20261204102521_lifestyle_tags.sql`: catalog `lifestyle_tags` (16 seeded tags, DE/EN labels) + `profile_tags`.
- `20261204102532_profile_photos.sql`, `20261204102546_seeker_prefs.sql`, `20261204102557_listings.sql` (+ `listing_photos`).
- `20261204102953_photo_reorder_rpcs.sql`: security invoker `reorder_profile_photos(uuid[])`, `reorder_listing_photos(uuid, uuid[])`.
Tests in `supabase/tests/`: `profiles_birthdate_lock`, `lifestyle_tags`, `profile_photos`, `seeker_prefs`, `listings`, `schema_guards` (+ existing `profiles_rls`).
Contract: `docs/api.md`. Types: `packages/shared/db-types.ts`.

## How to use it
`npx supabase db reset --network-id local-network`, `npx supabase test db`, `npx supabase db lint --schema public,private --level warning`, `npm run -s db:types`. Client usage examples in `docs/api.md`.

## Decisions and why
- Owner-only RLS on every new table; no cross-user reads yet. Discovery (P2) must be an RPC that never returns `location`, `birthdate` or email.
- Role gate through `private.is_onboarded_as(role)`: requires `onboarding_done`, because role is only locked after onboarding (a default-`seeker` user could otherwise create prefs and then onboard as host).
- Birthdate lock via BEFORE UPDATE trigger (RLS cannot compare old/new); the column grant stays so onboarding can set it. Error `42501`.
- Column grants: ids, owner columns (except below), timestamps not client-writable. `seeker_prefs.profile_id` IS in the update grant because PostgREST upserts put every sent column into `ON CONFLICT DO UPDATE SET`; the policy's WITH CHECK pins it to `auth.uid()` (tested).
- Photo rows store storage paths only; path must start with the owning row id (`<profile_id>/` or `<listing_id>/`), regex-restricted, no `..`. P3 storage policies should follow this layout or amend it.
- Position uniqueness is `deferrable` (statement-end check) so a single UPDATE can swap; reorder RPCs exist because with all slots used no client-side sequence of single-row updates can reorder.
- No GIST index on `listings.location` / `seeker_prefs.location` yet: P2 adds it with the discovery RPC (an unused index would only be advisor noise now).
- Tag catalog is reference data seeded in a migration (no personal data).

## Contracts other agents depend on
Tables `lifestyle_tags`, `profile_tags`, `profile_photos`, `seeker_prefs`, `listings`, `listing_photos`; enum `wg_type`; RPCs `reorder_profile_photos`, `reorder_listing_photos`; geography input as EWKT `SRID=4326;POINT(lon lat)`. Details and error codes in `docs/api.md`.

## Not done / known gaps / unverified
- Verified locally (CLI v3.0.0, 2026-12-04): db reset, pgTAP 161/161 pass (7 files), db lint public+private clean, security + performance advisors via local MCP: no findings.
- Performance advisor `unused_index` is usage-stats based: on a fresh DB `profile_tags_tag_slug_idx` (needed for the FK) shows as INFO until something scans it; after the pgTAP run (cascade test) it is clear. Don't drop it, that would trigger `unindexed_foreign_keys`.
- Upsert of `seeker_prefs` checked via local PostgREST with a throwaway local user; other tables only via pgTAP, no app run.
- No storage buckets/policies (P3), no discovery RPC or location index (P2), no per-host listing cap or rate limits (P6).
- Changing role after onboarding is still unsupported; changing birthdate after onboarding now needs a future support/admin path.

## Notes for other agents
- **Gotcha:** `npx supabase db reset` without `--network-id local-network` recreates the DB container on the default `supabase_network_wg-swiper` network while the rest of the stack stays on `local-network`: auth/realtime crash-loop (can't resolve the DB host), pg_meta and the MCP advisors fail, and the DB port binds to 0.0.0.0 again. pgTAP still passes, so it's easy to miss. Always pass `--network-id local-network` to reset too (it's a global flag). Same for `npx supabase test db --network-id local-network` (the pg_prove container otherwise can't resolve `db`) and `db lint`.
- On Docker Desktop (Windows) the loopback network kept IPv4 ports on 127.0.0.1, but the host still listened on IPv6 `::` for the published ports (seen via `Get-NetTCPConnection`). Not investigated further.
- `supabase_vector_wg-swiper` (log collector) was restart-looping during this task; it didn't affect DB, tests or advisors.
