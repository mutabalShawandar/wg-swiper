---
title: Weighted compatibility score for the Discover feed
type: feature
branch: feat/matching-score-engine
pr: <filled in PR description>
status: done
date: 2026-12-08
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
Issue #66. `get_discovery_feed()` previously only hard-filtered candidates
(`private.listing_fits_prefs`) and fell back to an incidental ordering (distance bucket, ties by
id). This adds a real weighted compatibility score that re-ranks the already-eligible set.

- `supabase/migrations/20261208004025_matching_score.sql`:
  - New `private.compatibility_score(p_seeker_profile_id uuid, p_listing_id uuid) returns numeric`
    -- a 0..100 weighted score, `stable`, `set search_path = ''`, revoked from
    `public`/`anon`/`authenticated` (same policy as the other `private.*` helpers).
  - `create or replace function private.get_discovery_feed(...)` -- same signature/return shape,
    now orders both directions (seeker→hosts, host→seekers) by `compatibility_score` descending
    instead of distance alone. `private.listing_fits_prefs` and all other eligibility rules
    (`is_hidden_pair`, onboarding, active/unexpired) are untouched.
- `supabase/tests/compatibility_score.test.sql` (new, 17 pgTAP assertions): unit tests per
  scoring factor (tag overlap, budget margin, wg_type 3-tier ordering, distance, move-in), two
  null-safety cases (no `seeker_prefs` row at all; `budget_min = budget_max`), an end-to-end
  ranking check through `get_discovery_feed()`, and a check that scoring never overrides the
  budget filter even when every other factor is tied.
- `supabase/tests/discovery_feed.test.sql`: updated the handful of assertions that depended on
  the old distance-only ordering (host `b6` now legitimately outranks `b1` for seeker `a1` --
  better budget margin outweighs a ~2 km distance difference); everything else (filtering,
  pagination mechanics, privacy leak checks, swipe exclusion) is unchanged and still passes
  unmodified.
- `docs/api.md`: new "Ranking (#66)" subsection under `get_discovery_feed` documenting the
  formula/weights table; updated the returns table and paging note (no longer "nearest listing" /
  "distance_km ascending", now "top-scoring listing" / "compatibility score descending").
- `apps/mobile/src/features/discover/types.ts` and `api.ts`: comment-only updates ("nearest" →
  "best-matching (highest compatibility score)") -- the code itself (`listings?.[0]`) needed no
  change since it already just takes the first item of the ordered array.
- `packages/shared/db-types.ts`: regenerated (`supabase gen types typescript --local`, then
  `prettier --write`); byte-identical to before, since `private.compatibility_score` isn't a
  public-schema object and `get_discovery_feed`'s shape didn't change. Not re-committed (no diff).

## How to use it
```sql
select private.compatibility_score(seeker_profile_id, listing_id); -- internal only, not exposed via PostgREST
select * from public.get_discovery_feed(); -- unchanged call site; rows now come back best-match-first
```
No client-side contract change: same RPC name, args, and return columns as before.

## Scoring formula (weights documented in full in `docs/api.md`)
0..100, weighted sum of five 0..1 factors:
- **30** shared lifestyle tags (`profile_tags` overlap, capped at 4 shared tags for full credit)
- **25** budget margin (`(budget_max - rent_warm) / (budget_max - budget_min)`, clamped to 0..1;
  `budget_min = budget_max` handled as an exact-match pass/fail to avoid divide-by-zero)
- **20** wg_type match quality: 1.0 exact match to `preferred_wg_types`, 0.6 seeker had no
  preference, 0.2 a type outside the preference (already excluded by the filter, but the score
  itself must not error on it)
- **15** distance: `1 - min(coarse_distance_m, 30000) / 30000` when the seeker has a search
  point, else a neutral 0.5
- **10** move-in overlap: `1 - min(|available_from - move_in_from|, 60 days) / 60 days` when both
  sides have a date, else a neutral 0.5

For a host's seeker cards, the score is computed per (seeker, one of the host's own fitting
listings); the **best**-scoring listing drives the sort key, the displayed `distance_km`, and
(for seeker cards on the host side there's no listing array, so this only matters for host cards)
the `city`/`district`/`plz` and `listings[0]` shown. A seeker without a saved `seeker_prefs` row
gets the neutral defaults for budget/wg_type/distance/move-in and is still differentiated by tag
overlap alone.

## Decisions and why
See `.agents/decisions/2026-12-08-matching-score-no-external-library.md` for the "why not an
existing library" research (issue #66 already had this written up) and the weight rationale.
Keyset-pagination note: the cursor's `"<int>:<uuid>"` shape is unchanged; the integer is now
`round((100 - score) * 1000)` (inverted and scaled so ascending-cursor comparisons still mean
"best score first"), not a distance bucket. Range is 0..100000, always fits the cursor's existing
`[0-9]{1,6}` regex, so the cursor format/validation didn't need to change.

## Contracts other agents depend on
- `get_discovery_feed`'s RPC name, arguments, return columns, and cursor *format* are all
  unchanged -- only row order and the meaning of `distance_km`/`city`/`district`/`plz` on a host
  card shifted from "nearest listing" to "best-scoring (top) listing". Any other code reading
  those fields should already be fine (mobile's `coverPhotoRef`/listing display just reads
  `listings?.[0]`, which is still correct).
- `private.compatibility_score(uuid, uuid)` is available for future RPCs/reports that want a fit
  number, but it is **not** exposed to any client role -- only call it from another `security
  definer`/internal function, same as `private.listing_fits_prefs`.
- Weights live only in the migration's comment and `docs/api.md`; there is no weights table/config
  (not built per #66's "weights open to tuning" -- tuning today means a new migration).

## Not done / known gaps / unverified
- No weight-tuning mechanism (e.g. a config table) -- out of scope per the issue; weights are a
  documented constant in SQL. A future task could add one if product wants live tuning.
- `stay_months` is still not used anywhere (matching or filtering) -- pre-existing gap, not
  touched here.
- Mobile: comment-only changes, no logic change needed. `npm run typecheck` and `npm test` in
  `apps/mobile` could **not** be verified in this worktree: a fresh `npm install` here leaves
  `react-native-reanimated` unable to resolve `./SharedTransitionBoundaryNativeComponent`,
  failing **all 20** existing test suites and `tsc --noEmit` on two files I never touched
  (`SwipeableCard.tsx`, `SwipeDeck.tsx`) -- this reproduces with a clean `git stash` too, so it
  predates this branch and is an environment/dependency-install issue in this worktree, not
  something this change caused. `npm run lint` (eslint) and `prettier --check` both ran clean
  (the latter had pre-existing warnings on the two files I touched, confirmed present before my
  edit too via `git stash`). Orchestrator/CI should verify mobile typecheck/tests from an
  environment with a working `node_modules` (e.g. the main checkout, or CI's own install).
- Local Supabase CLI (`3.0.0`) nags that `npx supabase test db` should be run right after a fresh
  `npx supabase db reset --network-id local-network` in this environment -- running `test db`
  without an immediately preceding reset was occasionally flaky (stale container state serving
  pre-migration function definitions) during this session. Always reset immediately before
  testing.
- Weight values (30/25/20/15/10) and the specific normalization curves (tag cap at 4, distance
  cap at 30 km, move-in cap at 60 days) are my judgment calls per the issue's "weights open to
  tuning" -- flagged for product review, not validated against real user behavior.

## Notes for other agents
- Reuse `private.compatibility_score` rather than re-deriving fit logic elsewhere; it already
  handles all the null-safety cases (no prefs, no location, no dates, zero-width budget band).
- If #65 (real geocoding, parallel branch `feat/real-geocoding`) changes how `seeker_prefs.location`
  or `listings.location` are populated/validated, the distance factor here (`private.coarse_distance_m`)
  is unaffected -- it only reads whatever `extensions.geography` value is already stored, same as
  `private.listing_fits_prefs` always has.
