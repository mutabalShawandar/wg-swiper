---
title: P2 DB – swipes, matches, discovery feed, blocks and reports
type: feature
branch: feat/db-swipes-matches
pr: <filled in PR description>
status: done
date: 2026-12-04
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
Migrations in `supabase/migrations/` (new, forward-only):
- `20261204115300_swipes_matches_blocks_reports.sql`: enums `swipe_direction`, `report_reason`; tables `swipes`, `matches`, `blocks`, `reports` with RLS (select own / participant only), no client write grants, FK indexes.
- `20261204115400_swipe_match_safety_rpcs.sql`: `swipe`, `unmatch`, `block`, `unblock`, `report_user` (security definer in `private`, invoker wrappers in `public`); helpers `private.lock_pair`, `private.apply_block`.
- `20261204115500_discovery_feed.sql`: `get_discovery_feed`, `get_matches`; helpers `private.coarse_distance_m`, `private.distance_bucket_km`, `private.listing_fits_prefs`, `private.is_hidden_pair`, `private.age_years`.
Tests in `supabase/tests/`: `swipes_matches`, `blocks_reports`, `discovery_feed`. Contract: `docs/api.md`. Types: `packages/shared/db-types.ts`. ADR: `.agents/decisions/2026-12-04-discovery-cards.md`.

## How to use it
`npx supabase db reset --network-id local-network`, `npx supabase test db --network-id local-network`, `npx supabase db lint --network-id local-network --schema public,private --level warning`, `npm run -s db:types`. Client calls: `supabase.rpc('get_discovery_feed' | 'swipe' | 'unmatch' | 'block' | 'unblock' | 'report_user' | 'get_matches', …)`, see `docs/api.md`.

## Decisions and why
See the ADR. Short: one card per person (host card carries up to 5 fitting listings); pass → like allowed, like final, unmatch final; reporting always blocks; block via RPC because it ends matches; a swipe on someone who blocked you behaves like an unanswered like (recorded, no match, same errors) so `swipe` responses never reveal a block (feed disappearance is a documented residual); blocking turns the blocker's like into a pass so unblock can't revive it; distance from ~2 km snapped grid points, rounded up, min 3 km ("< 3 km"), no caller-supplied point/radius; keyset order by distance bucket then profile id, limit clamped 1..50.

## Contracts other agents depend on
- RPC names, args, return shapes and error codes in `docs/api.md` (P4 discover/chat, P5 settings code against them).
- `matches` rows: active when `unmatched_at is null`; chat (P3/P4 messages) should require an active match.
- Generated types mark nullable RPC columns as non-null; validate feed rows with zod using the nullability in `docs/api.md`.
- Error code `P0002` from `swipe` means "card no longer available": drop it from the stack.

## Not done / known gaps / unverified
- Verified locally (CLI v3.0.0, 2026-12-04): db reset, pgTAP 342/342 (11 files, incl. `swipe_block_privacy`), db lint public+private clean, security and performance advisors via local MCP: no findings (after a test run; FK indexes show `unused_index` INFO on a fresh DB until the cascade test scans them, same as P1).
- Concurrent mutual like checked once by hand with two psql sessions (the second waited on the pair lock and got `matched = true`); not covered by pgTAP.
- Not exercised through PostgREST/the app; no seed data for discovery yet (P3 seed task).
- Feed performance not measured; fit check is a per-row function, no GIST index (see ADR follow-ups).
- No block-list-with-names RPC (P5 settings needs one), no moderator role, no rate limits on swipes/reports (P6). `stay_months` unused.
- Security review follow-ups (not fixed here): no rate limits on location changes, feed calls, swipes or reports (P6); reports are unlimited and can be duplicated (P6); report evidence is cascade-deleted with the reported account, which moderation may need to retain (P6/P7, GDPR trade-off); the host-feed fit check runs per (listing, prefs) pair and won't scale without a prefilter (see ADR).
- Location precision: a seeker moving their own search point can still find a listing's ~2 km grid cell (village level in rural areas); see ADR.
- Host-side residual: a host can learn whether a seeker's (snapped) search point is within the seeker's radius of a listing they control; bounded to grid-cell precision, needs many listing edits; rate limits (P6) would further limit it.

## Notes for other agents
- Never add a direct client write path to these tables; extend the `private` RPCs.
- Keep any new cross-user read in a security definer function that returns only the card fields (no `location`, `birthdate`, email); `discovery_feed.test.sql` has privacy assertions to copy.
- Same reset gotcha as P1: always pass `--network-id local-network`.
