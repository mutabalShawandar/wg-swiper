---
title: Bulk dev seed data (NRW region)
type: change
branch: chore/bulk-dev-seed-nrw
pr: https://github.com/mutabalShawandar/wg-swiper/pull/62
status: done
date: 2026-12-08
security: SAFE @ e0bef47
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `supabase/seed/generate-regional-seed.js` — a generator (not run at seed-apply time) that emits a
  frozen `.sql` dev-seed file for one region from a small config (city list + fixed UUID pool).
- `supabase/seed/dev-bulk-seed-nrw.sql` — its output, committed: 10 host+listing pairs and 20 seeker
  accounts across 10 real North Rhine-Westphalia cities.
- `docs/api.md` — new "Bulk regional seed" subsection documenting how to apply it.

## How to use it
Same convention as the existing `dev-accounts.sql`: not auto-applied by `db reset`/`test db`, run by
hand afterward:
```
PGPASSWORD=postgres psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/seed/dev-bulk-seed-nrw.sql
```
To generate a new region's batch later: edit `REGION_SLUG`/`CITIES`/`UUIDS` at the top of
`generate-regional-seed.js`, regenerate a fresh UUID pool (`node -e "for(let i=0;i<N;i++)console.log(require('crypto').randomUUID())"`),
run the script, commit its output as a new `dev-bulk-seed-<region>.sql`. Don't hand-edit the
generated `.sql`.

## Decisions and why
- **Generator script + frozen output, not a runtime-parameterized seed.** Keeps the actual applied
  file reviewable/diffable like `dev-accounts.sql`, while avoiding ~30 accounts' worth of hand-typed,
  error-prone SQL. The generator is a dev tool; the `.sql` file is the real artifact.
- **Fixed v4 UUIDs baked into the generator, not generated at apply time.** Required for the same
  idempotent `ON CONFLICT DO NOTHING` pattern every other seed file uses, and avoids repeating the
  non-RFC4122-placeholder bug from #40.
- **No photos.** `dev-accounts.sql`'s two accounts already exercise the photo pipeline; this batch
  exists purely to give discovery/matching real variety, so photo_paths come back as empty arrays
  for all 30 accounts. Scope call, not an oversight — flagged in the file's own header comment too.
- **Deliberate type-filter mismatches.** 3 of the 10 cities' "narrow" seekers have a
  `preferred_wg_types` that does NOT match their own city's listing type (Köln, Aachen, Bochum) —
  verified live against the real `get_discovery_feed()` RPC (empty feed for that account). This is
  intentional variety (exercises the wg_type filter, not just the happy path), not a bug: the
  "wide" (no type preference) seeker in every city still gets a real cross-match both ways.

## Contracts other agents depend on
- Seed convention: same password (`wg-swiper-local-seed-2026`) and `.local` email domain as
  `dev-accounts.sql`; new accounts use `<name>.<seeker|host>.nrw@wg-swiper.local`.
- `supabase/seed/generate-regional-seed.js`'s config shape (`CITIES` array fields, `UUIDS` pool) is
  the pattern to copy for a future region's seed, per its header comment.

## Not done / known gaps / unverified
- No photos for any of the 30 accounts (see above — explicit scope decision, not forgotten).
- Not yet verified against the mobile app UI directly (only against the real `get_discovery_feed()`/
  `get_matches()` RPCs via direct HTTP calls after sign-in, which is the actual code path the app
  uses — but no manual swipe-in-app pass was done this round).
- Ran `supabase db reset` + `supabase test db --network-id local-network` clean (448/448 pgTAP) and
  `supabase db lint --network-id local-network` (no new findings outside the pre-existing
  `extensions` schema baseline) before applying either seed file, confirming this change (seed data
  only, no migrations) doesn't affect schema health.

## Notes for other agents
- Don't add this file's accounts to `supabase/seed.sql` / `config.toml`'s `[db.seed]` — same reason
  as `dev-accounts.sql`: several pgTAP tests count rows globally.
- If you need yet more regional variety later, extend via a new `generate-regional-seed.js` run
  (new region config + new output file) rather than growing this one file further.
