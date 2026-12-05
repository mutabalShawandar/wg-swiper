---
title: Storage buckets, policies, photo cleanup and dev seed accounts
type: feature
branch: feat/db-storage-photos
pr: https://github.com/mutabalShawandar/wg-swiper/pull/27
status: done
date: 2026-12-05
security: SAFE @ 0d0759d5a40fe3436481a46012fa91b78459a971
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
Migrations in `supabase/migrations/` (new, forward-only):
- `20261205014704_storage_buckets_policies.sql`: two private storage buckets, `profile-photos` and `listing-photos` (5 MiB limit, jpeg/png/webp only); helpers `private.safe_uuid`, `private.is_blocked_pair`, `private.listing_host`; 8 RLS policies on `storage.objects` (select/insert/update/delete per bucket).
- `20261205014715_photo_cleanup_triggers.sql`: `private.cleanup_profile_photo_object()` / `private.cleanup_listing_photo_object()` (security definer `after delete` triggers on `profile_photos`/`listing_photos`) that remove the matching `storage.objects` row.

Tests in `supabase/tests/`: `storage_photos.test.sql` (25 assertions: bucket privacy, path ownership on insert/update/delete, block-gated select, anon has no access), `photo_cleanup_triggers.test.sql` (9 assertions: direct delete, cascade via listing delete, cascade via `auth.users` delete).

Not migrations (deliberately NOT auto-applied by `db reset`/`supabase test db` — see "Decisions" below): `supabase/seed/dev-accounts.sql` (two complete test accounts) and `supabase/seed/upload-dev-photos.sh` (uploads a real placeholder JPEG to every seeded photo path via the Storage API).

Docs: `docs/api.md` — new "Storage (photos) (#26)" section (bucket names, path convention, policy summary, upload flow, cleanup limitation, new helpers) and "Seed test accounts" subsection; "Internal helpers" list updated; the old "Photo paths ... (P3)" placeholder note removed.

## How to use it
```
npx supabase db reset --network-id local-network
npx supabase test db --network-id local-network
npx supabase db lint --network-id local-network --schema public,private --level warning
```
Dev seed (manual, after a reset, local stack only):
```
PGPASSWORD=postgres psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/seed/dev-accounts.sql
bash supabase/seed/upload-dev-photos.sh
```
Client usage (mobile side): `supabase.storage.from('profile-photos' | 'listing-photos').upload(path, file)` / `.createSignedUrl(path)` / `.download(path)` / `.remove([path])`, `path` = `<profile_id or listing_id>/<file>`. No RPC wraps upload/delete; authorization is entirely the `storage.objects` RLS policies. After upload, insert the `profile_photos`/`listing_photos` row with the same path (unchanged from P1).

## Decisions and why
- **No `upload_profile_photo`/`delete_profile_photo` RPC**, diverging from a placeholder contract the mobile task may have assumed (`gh pr list`/`.agents` showed no in-flight mobile work yet, and `docs/api.md` had no such placeholder committed — I could not confirm one existed beyond the orchestrator's prompt, so documented the divergence explicitly either way). An RPC cannot carry a multipart file upload; Supabase's own model is the Storage SDK + RLS on `storage.objects`, which is what I built. Bucket name `profile-photos` and path `<id>/<file>` do match what was described as the assumed placeholder.
- **Read policy uses blocks only, not `private.is_hidden_pair`.** `is_hidden_pair` (P2) also hides already-swiped/matched pairs — exactly backwards for storage, where a match must keep seeing the other person's photos (chat). Added `private.is_blocked_pair` instead. This is slightly more permissive than full discovery-feed eligibility (role/budget/location fit isn't re-checked at the storage layer) but enforces the one real privacy boundary: a block, in either direction, cuts off the photo read.
- **Cleanup trigger does a direct SQL delete on `storage.objects`**, opted into via `set local storage.allow_delete_query = 'true'` inside the security definer function (Supabase's `storage.protect_delete` trigger blocks any raw delete otherwise). This matches what the task asked for (a SQL-only security definer implementation) but is a known partial fix — see "Not done" below.
- **Seed accounts live outside the auto-applied seed path.** Discovered by running `supabase test db` with them in `supabase/seed.sql`: 13 pre-existing assertions across `discovery_feed.test.sql`, `listings.test.sql` and `profiles_rls.test.sql` failed because they count rows/profiles globally. Rather than rewrite other teams' test semantics, moved the fixture to `supabase/seed/dev-accounts.sql` (manual, idempotent via `ON CONFLICT DO NOTHING`) plus a separate upload script for real image bytes (binary content can't go through a SQL seed file at all).
- Bucket split mirrors the table split (`profile-photos`/`profile_photos`, `listing-photos`/`listing_photos`) rather than one shared bucket, so the ownership check for each is a single, simple predicate (own-folder vs. own-listing) instead of a branch.

## Contracts other agents depend on
- Bucket names: `profile-photos`, `listing-photos` (both private, 5 MiB, image/jpeg+png+webp only).
- Path convention (unchanged from P1, now actually enforced by storage RLS too): `<profile_id|listing_id>/<file>`, file `[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}`, max 200 chars, no `..`, no leading `/`.
- No upload/delete RPC — use the Storage SDK directly, then write the `profile_photos`/`listing_photos` row yourself (same as before #26).
- `private.is_blocked_pair`/`private.listing_host`/`private.safe_uuid` are internal (granted to `authenticated` only because RLS policies evaluate as the querying role, not callable usefully as a feature by client code).
- `npm run db:types` run and diffed: no change (storage/private schemas aren't in `config.toml`'s exposed `schemas`), so `packages/shared/db-types.ts` needed no commit from this task.

## Not done / known gaps / unverified
- **Blob removal on delete is not guaranteed.** The cleanup triggers remove the `storage.objects` catalog row but, since they bypass the Storage API, may leave the underlying bytes orphaned in the storage backend. Flagged explicitly for the security reviewer; a real fix needs an edge function/cron calling the Storage API, or a reconciliation job (out of scope here).
- **Account deletion** itself doesn't exist yet as a feature (no RPC in the repo); the cleanup triggers were verified to fire correctly via `on delete cascade` from `auth.users` → `profiles` → `profile_photos` (see `photo_cleanup_triggers.test.sql`), so whenever that RPC is built it gets photo cleanup for free, but there's no real account-deletion flow to test end-to-end yet.
- **Mobile login verified manually, not via pgTAP:** both seed accounts (seeker/host) were confirmed end-to-end against the real local Auth + Storage API with `curl` (password sign-in, then one account reading the other's uploaded profile photo through the real RLS-gated endpoint) — not part of the pgTAP suite, which only covers the DB layer.
- **No Supabase security/performance advisors available in this session** (local stack, no MCP tool for them reachable here) — the closest local equivalent, `supabase db lint --schema public,private --level warning`, is clean (no findings). The orchestrator/reviewer should re-check true advisors once this merges to a project where they're reachable.
- Storage MIME/size limits (5 MiB, jpeg/png/webp) are a judgement call, not specified anywhere else in the repo; revisit if the mobile upload flow needs something different (e.g. HEIC from iOS before client-side conversion).
- No storage-side rate limiting on uploads (consistent with P2's existing note that rate limits are a P6 follow-up across the board).

## Notes for other agents
- If you build account deletion: it needs nothing extra for photos (cascade already reaches the cleanup triggers) — but see the blob-removal gap above before calling it fully solved.
- If you add more photo-bearing tables/buckets later, copy the `is_blocked_pair`-gated select / own-folder write policy pattern here, not `is_hidden_pair` (that one is for feed composition, not storage access).
- Re-run `supabase/seed/dev-accounts.sql` + `upload-dev-photos.sh` after every `db reset` if you want working manual-test accounts; they're intentionally not part of the automatic reset path (see "Decisions").
