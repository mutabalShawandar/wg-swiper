---
title: Weighted compatibility scoring built in-house, no external matching library
type: decision
branch: feat/matching-score-engine
pr: <filled in PR description>
status: done
date: 2026-12-08
security: pending
---
<!-- Public repo. Names only, never values. -->

## Context
Issue #66: `get_discovery_feed()` only hard-filtered candidates (`private.listing_fits_prefs`:
city/radius, budget, wg_type, move-in) and otherwise fell back to an incidental ordering
(distance bucket, ties by id). Two listings that both pass the filter were indistinguishable in
rank regardless of how well they actually fit. Before building a scoring function, looked for a
trusted open-source matching engine to use instead.

## Decision: no suitable existing library, build a custom SQL scoring function

- **[matchingR](https://cran.r-project.org/web/packages/matchingR/vignettes/matchingR-intro.html)**
  (R/C++, Irving's stable-roommate algorithm, Gale-Shapley, TTC) solves a *different* problem:
  optimal one-to-one pairing assignment from a full utility matrix (e.g. assigning N roommates to
  N roommates so no pair would both rather swap). Discover is a ranked, continuously-swipeable
  *list* for one seeker against many listings, not a one-shot global assignment -- and pulling an
  R runtime in next to a Supabase/Postgres + Expo stack isn't a sane dependency for this.
- Stable-roommate reference implementations (e.g. small JS "dyad finder" demos) are reference
  code, not maintained libraries, and solve the same wrong problem for this use case.
- No existing open-source library was found that scores/ranks a swipe-card list by weighted
  multi-factor fit for a roommate/flatshare context specifically. This is a weighted-scoring
  problem (sum of normalized factors), not a hard combinatorial-optimization one.

**Conclusion:** build `private.compatibility_score(p_seeker_profile_id uuid, p_listing_id uuid)`
directly as a SQL function alongside the existing filter logic, same architecture
`private.listing_fits_prefs` already uses (see `.agents/decisions/2026-12-04-discovery-cards.md`).
No new runtime, no new dependency, no new table. Filtering and scoring stay two separate concerns:
`listing_fits_prefs` decides eligibility, `compatibility_score` only re-ranks the eligible set.

## Weights (documented in full in `docs/api.md`)
0..100 total, weighted sum of five 0..1 factors: shared lifestyle tags (30), budget margin (25),
wg_type match quality (20), distance (15), move-in overlap (10). Each factor has a null-safe
neutral default (0.5, or 0.6 for "no wg_type preference") so a seeker without saved
`seeker_prefs`, or without a search point, is never scored at zero and the function never errors.
Weights are tunable; they are not a product promise, just a documented, deliberate starting point.

## Consequences / follow-ups
- Weights were chosen by judgment (tags and budget weighted highest as the most personal/concrete
  signals; wg_type and distance lower since the hard filter already constrains them; move-in
  lowest as the coarsest signal), not from any A/B data -- there is none yet. Revisit once there is
  real swipe/match outcome data to tune against.
- `private.compatibility_score` is a plain `stable` SQL function (not `security definer`); it is
  revoked from `public`/`anon`/`authenticated` like the other `private.*` filter helpers and is
  only reachable through the existing `security definer` `get_discovery_feed()`.
- Performance: same shape as `listing_fits_prefs` -- evaluated per (seeker, listing) pair, fine for
  one launch city. If volume grows, the same GIST-prefilter follow-up noted in the 2026-12-04
  discovery-cards decision applies to scoring too.
