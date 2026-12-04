---
title: Discovery cards, re-swipe, report-blocks and coarse distance
type: decision
branch: feat/db-swipes-matches
pr: <filled in PR description>
status: done
date: 2026-12-04
security: pending
---
<!-- Public repo. Names only, never values. -->

## Context
Issue #19 (P2 DB) needs a discovery feed, swipes, matches, blocks and reports; #15 forbids exposing exact locations or allowing triangulation. Several shapes were possible; these are the choices and why.

## Decisions

### 1. One card per person, not per listing
`swipes.target_id` is a profile and a match is between two people, so the feed returns one card per host (with up to 5 of their fitting active listings, nearest first) rather than one card per listing.
- Rejected "one card per listing": a host with three listings would appear three times, and liking one listing but passing another would have no meaning in a profile-to-profile swipe/match model.
- Consequence: the seeker likes the host, not a specific room. If per-room interest is needed later, add an optional `listing_id` to `swipes`/`matches`.
- Hosts see seeker cards only if the seeker saved prefs that fit at least one of the host's active listings; a host with no active listing sees nobody. Seekers without prefs see every host with an active listing (no filters, no distance) so a new seeker isn't stuck on an empty stack.

### 2. Re-swipe: pass → like allowed, like is final
Supports an "undo pass" button without a separate table. Anything else repeated (like again, pass again, like → pass) is `23505`. One server-side exception: blocking turns the blocker's like into a pass (see 5). Unmatch is final: both likes stay, so the pair never reappears or rematches. Kept simple on purpose; a "reset my passes" feature could later delete pass rows.

### 3. Reporting always blocks
`report_user` files the report and blocks the reported user (ending any match) in one call. A user who reports someone should never be shown them again, and one button is simpler and safer for App Store review than an optional second step. Unblocking later is possible via `unblock`.

### 4. Block/unblock via RPCs, not owner-scoped inserts
Blocking must also end the match, which clients can't write. So `blocks` has no client write grant; `block`/`unblock`/`report_user` (security definer in `private`) do it, serialised per pair with an advisory lock shared with `swipe`.

### 5. Blocks are undetectable from `swipe` responses
If the target blocked the caller, `swipe` records the swipe with the normal rules (same `23505` cases) but never creates a match and returns `(false, null)`, exactly like a like nobody answered. `P0002` is only for unknown / not onboarded / same-role targets, blocks the caller made, and existing (or ended) matches, all of which the caller already knows about.
- Rejected (first version): `P0002` for blocks in both directions. The security review showed it leaks: a repeat like gives `23505` before the block and `P0002` after, and the surviving swipe row rules out account deletion.
- Unblock restores nothing. Blocking turns the blocker's like on the blocked user into a pass, so after an unblock only a new like from the former blocker (pass → like) can lead to a match. A second review found the first version revived the old like (the blocked user's later like matched with no new action from the blocker).
- Known residual: if A has not swiped B yet, B disappearing from A's feed after B blocks A is observable. For a single account it looks the same as B deactivating a listing, changing prefs or deleting the account, but a second account with the same prefs could confirm it. Accepted, because the only alternative is keeping the blocker in the blocked user's feed.

### 6. Coarse distance (#15)
- The caller can't pass a point or radius; the feed uses only the caller's stored prefs/listings.
- Distance is computed between points snapped to a ~2 km grid (0.03° lon × 0.02° lat, about 2.0 × 2.2 km in Germany) and rounded up to whole km, minimum 3 ("< 3 km"). The radius filter uses the same snapped distance. Since the exact point never enters the computation, moving one's own search point (or a host moving a listing) and watching bucket changes reveals at most the grid cell (about 4-5 km²).
- Realistic precision: in cities that is coarser than the district already shown; in rural areas it can narrow a listing down to a village or a few streets. A first version used a ~1 km grid; a security review recovered the exact cell by trilateration, so the grid was doubled. Rate limits on location changes and feed calls (P6) are the next layer.
- Rejected: plain rounding of the true distance (bucket boundaries can be found by moving one's own point, which reveals the exact position).

### 7. Ordering and cursor
Ordered by distance bucket (unknown last), then profile id, with a keyset cursor `"<bucket>:<uuid>"`. Stable and cheap; no relevance score yet.

## Consequences / follow-ups
- Performance: the fit check is a non-inlined SQL function evaluated per (listing, prefs) pair; fine for one launch city. When volume grows, add a GIST prefilter on `listings.location` (with a margin for the snapping) or precomputed grid cells.
- `stay_months` is not used in matching yet.
- No moderator role: reports are readable only by the reporter; moderators use the service role/dashboard for now.
