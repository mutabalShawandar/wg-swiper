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
Supports an "undo pass" button without a separate table. Anything else repeated (like again, pass again, like → pass) is `23505`. Unmatch is final: both likes stay, so the pair never reappears or rematches. Kept simple on purpose; a "reset my passes" feature could later delete pass rows.

### 3. Reporting always blocks
`report_user` files the report and blocks the reported user (ending any match) in one call. A user who reports someone should never be shown them again, and one button is simpler and safer for App Store review than an optional second step. Unblocking later is possible via `unblock`.

### 4. Block/unblock via RPCs, not owner-scoped inserts
Blocking must also end the match, which clients can't write. So `blocks` has no client write grant; `block`/`unblock`/`report_user` (security definer in `private`) do it, serialised per pair with an advisory lock shared with `swipe`.

### 5. Uniform "target not available" error
`swipe` returns the same `P0002` for unknown, not onboarded, same role, blocked either way and already matched, so a user can't detect that someone blocked them.

### 6. Coarse distance (#15)
- The caller can't pass a point or radius; the feed uses only the caller's stored prefs/listings.
- Distance is computed between points snapped to a ~1 km grid (0.015° lon × 0.01° lat) and rounded up to whole km, minimum 2 ("< 2 km"). The radius filter uses the same snapped distance. Since the exact point never enters the computation, moving one's own search point (or a host moving a listing) and watching bucket changes reveals at most the grid cell, which is coarser than or similar to the PLZ/district already shown.
- Rejected: plain rounding of the true distance (bucket boundaries can be found by moving one's own point, which reveals the exact position).

### 7. Ordering and cursor
Ordered by distance bucket (unknown last), then profile id, with a keyset cursor `"<bucket>:<uuid>"`. Stable and cheap; no relevance score yet.

## Consequences / follow-ups
- Performance: the fit check is a non-inlined SQL function evaluated per (listing, prefs) pair; fine for one launch city. When volume grows, add a GIST prefilter on `listings.location` (with a margin for the snapping) or precomputed grid cells.
- `stay_months` is not used in matching yet.
- No moderator role: reports are readable only by the reporter; moderators use the service role/dashboard for now.
