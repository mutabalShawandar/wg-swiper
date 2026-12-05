---
title: Discover screen wired to the real discovery feed and swipe RPCs
type: feature
branch: feat/discover-live-feed
pr: <filled in when opened>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `apps/mobile/src/features/discover/schema.ts` (new): zod schemas for `get_discovery_feed()`'s
  row shape (`discoveryRowSchema`, `discoveryListingSchema`) and `swipe()`'s result
  (`swipeResultSchema`), matching `docs/api.md`/the migrations column-by-column. Numeric fields
  use `z.coerce.number()` defensively (nested jsonb numerics can round-trip as strings).
- `apps/mobile/src/features/discover/api.ts` (new): `fetchDiscoveryPage` (calls
  `get_discovery_feed`, decides `nextCursor` from a short page), `swipeProfile` (calls `swipe`),
  `signPhotoUrls`/`coverPhotoRef` (signs only each card's cover photo, see "Decisions"),
  `mapRowToCard` (row -> `DiscoverCard`).
- `apps/mobile/src/features/discover/useDiscoverFeed.ts` (rewritten): real `useInfiniteQuery`
  hook (was a placeholder returning `mockCards` unconditionally). Returns
  `{ cards, isLoading, isError, refetch, fetchMore, isFetchingMore }`.
- `apps/mobile/src/features/discover/useSwipe.ts` (new): `useMutation` around `swipeProfile`;
  invalidates `@/features/matches`' `matchesQueryKey` on `matched: true`.
- `apps/mobile/src/features/discover/errors.ts` (new): `swipeErrorKey`, same pattern as
  `@/features/chat/errors.ts`'s `sendMessageErrorKey` -- maps `42501`/`P0002`/`23505` to specific
  i18n keys, generic fallback otherwise.
- `apps/mobile/src/features/discover/DiscoverScreen.tsx` (rewritten): `handleLike`/`handlePass`
  now call the real mutation (were empty no-op stubs); shows a dismissible, auto-hiding `Banner`
  (new, see below) on a new match or a swipe error; "empty feed" action now refreshes the real
  feed instead of replaying mock data.
- `apps/mobile/src/features/discover/SwipeDeck.tsx`: added two **optional**, backward-compatible
  props -- `onNearEnd` (fires once <= 3 cards remain) and `isLoadingMore` (shows the loading
  state instead of the empty state while a next page is in flight). Only consumer is
  `DiscoverScreen`/its own test, confirmed via grep before changing its contract.
- `apps/mobile/src/features/discover/types.ts`: `ListingCard`/`SeekerCard`/`WgType` corrected to
  match the real contract -- see "Decisions", this is the bulk of the non-obvious diff.
- `apps/mobile/src/features/discover/DiscoverCardView.tsx`: listing heading synthesized from
  `wgType`+place (no `title` field exists on a real row); tag labels resolved via
  `@/features/profile`'s `useLifestyleTags()` instead of a local i18n dictionary.
- `apps/mobile/src/features/discover/mockCards.ts`: kept (still used by
  `swipeDeck.test.tsx`/`mockCards.test.ts`) but no longer imported by the real screen anywhere,
  and its `wgType`/`tags` values now use the real catalog values so it can't drift from the real
  contract silently again.
- `apps/mobile/src/ui/Banner.tsx` + `index.ts` export (new): small transient overlay notice
  (title/message/dismiss), used for the match/error notices above. Reuses existing theme tokens
  (`colors.overlay`/`onOverlay`, already defined but previously unused) rather than inventing new
  ones.
- i18n: `discover.errors.{sessionExpired,targetGone,alreadySwiped,swipeFailed}`,
  `discover.match.{title,body}`, `discover.card.listingHeading`, `common.dismiss` added to
  `de.json`/`en.json`; `discover.tags.*` and `discover.wgType.*` removed (dead -- see
  "Decisions"); `discover.empty.restart`/`discover.card.photoListing` text adjusted.
- Tests: rewrote `__tests__/discover.test.tsx` (real RPC mocking via `setRpcResult`: feed +
  like -> match banner, pass -> no banner, empty feed, feed load error, `P0002` swipe error ->
  specific message) and `__tests__/swipeDeck.test.tsx` (now uses `renderWithProviders` since
  `DiscoverCardView` calls a TanStack Query hook; updated card fixtures to the real contract;
  added an `isLoadingMore` case). Updated `__tests__/i18n.test.ts`'s WG-type check to use
  `@/features/profile`'s real `WG_TYPES` instead of the old fictional list, and dropped its
  tags check (tags no longer have app-side i18n keys at all).
- `docs/api.md`: added a short "Mobile client (#42)" paragraph after `get_matches()` documenting
  the mapping decisions below (no RPC/contract changes -- the DB side was already fully and
  accurately documented).
- Screenshots (Expo web, local dev stack): `docs/screenshots/feat-discover-live-feed/`
  (`01-seeker-discover-empty.jpg`, `02-seeker-matches-seeded.jpg`, `03-host-discover-empty.jpg`
  -- see "Not done" for why there's no "liked a real card" screenshot).

## How to use it
- `import { DiscoverScreen } from './DiscoverScreen'` (unchanged route, `app/(tabs)/discover.tsx`).
- `import { Banner } from '@/ui'` for any other transient overlay notice.
- `fetchDiscoveryPage(cursor)` / `swipeProfile({ targetId, direction })` /
  `signPhotoUrls(bucket, paths)` in `api.ts` are the only direct RPC/storage calls; everything
  else goes through the two hooks.

## Decisions and why
- **The mock-data card types never matched the real DB contract, and this had to be fixed to
  wire real data at all, not just as polish.** Two concrete mismatches, both discovered while
  mapping real rows into `DiscoverCard`:
  - `ListingCard.wgType` was `'student' | 'professional' | 'mixed' | 'purpose'` (invented for
    #13's mock data). The real `public.wg_type` enum
    (`supabase/migrations/20261204102508_wg_type_and_role_helper.sql`) is `'zweck_wg' |
    'studenten_wg' | 'berufstaetigen_wg' | 'azubi_wg' | 'gemischte_wg'`, already correctly used
    elsewhere as `@/features/profile`'s exported `WgType`/`WG_TYPES` (see `WgTypePicker.tsx`,
    i18n `wgType.<value>`). Discover's own `discover.wgType.*` i18n keys were for the fictional
    values and would never have matched a real row. Fixed by re-using `@/features/profile`'s
    `WgType` (its public surface, same pattern onboarding already uses) and the shared
    `wgType.<value>` i18n keys; removed `discover.wgType.*`.
  - `CardBase.tags` was a fixed 9-value `LifestyleTag` union with matching `discover.tags.*` i18n
    labels. The real `lifestyle_tags` table (`20261204102521_lifestyle_tags.sql`) has 16 slugs
    across 5 categories (e.g. `non_smoker`, `has_pets`, `wg_events`) with labels stored **in the
    DB**, not the app, and already consumed that way by `@/features/profile`'s `TagPicker`. Fixed
    by typing `tags: string[]` and resolving labels via `useLifestyleTags()` the same way, with
    an unknown slug falling back to itself rather than crashing or disappearing.

  Both were pre-existing gaps from #13 (explicitly mock-data scope), not something #42 asked to
  fix, but shipping the real wiring on top of the fictional types would have been actively wrong
  (crashing on a missing i18n key, or showing nonsense WG-type labels) rather than just
  incomplete, so fixing them was part of "wire the real backend" rather than scope creep.
- **A listing card shows no `title` field (there isn't one).** `public.listings` has no title
  column at all; a host card's heading is synthesized client-side from `wg_type` + place
  (`discover.card.listingHeading`, new key). A host can have up to 5 fitting listings on one
  card; only the nearest is shown (no in-card carousel) -- flagged as a known simplification, not
  a silent drop, in `docs/api.md`'s new note and below.
- **Match notice: a small new `Banner` in `src/ui`, not a toast library.** Checked `src/ui` first
  per the task's instruction -- no existing banner/toast primitive. Added the smallest one that
  fits the existing component conventions (theme hook, `StyleSheet.create`, `accessibilityRole`),
  reusing the `overlay`/`onOverlay` color tokens that were already defined in `theme.ts` but
  unused anywhere -- strong signal this is exactly what they were added for. Deliberately generic
  ("New match!", no name) rather than naming the other person, since a listing/host card doesn't
  carry a host display name in this branch's minimal card shape (see above) and a name isn't
  needed for the notice to be useful; auto-dismisses after 5s (match) / 4s (error), also
  dismissible by tap.
- **Only the cover photo is ever signed, never the full `photos[]`/`listings[].photo_paths`
  arrays.** `DiscoverCardView` only ever renders `card.photos[0]`; signing every photo on every
  listing on every card would be pure waste. `coverPhotoRef()` in `api.ts` picks the one path
  (and which bucket it's in) per row, and the two photo-signing queries in `useDiscoverFeed`
  batch all covers needing each bucket into one `createSignedUrls` call each (same pattern as
  `@/features/matches`'s `useMatchPhotoUrls`, just split by bucket).
- **A host card's cover is always its nearest listing's own `listing-photos`, never a fallback
  to the host's `profile-photos` selfie.** A seeker is browsing rooms; if that listing has no
  photos yet, the card shows the placeholder rather than a photo of an unrelated person. No
  cross-bucket fallback logic needed as a result -- simpler and arguably more correct.
- **Pagination: `useInfiniteQuery`, fetch-ahead at <= 3 cards remaining, not "fetch when empty".**
  `SwipeDeck` gained two optional props (`onNearEnd`, `isLoadingMore`) rather than restructuring
  its index/state model; checked there were no other consumers before widening its contract.
  `fetchDiscoveryPage` calls a page "last" when it comes back shorter than `FEED_PAGE_SIZE`
  (can't ask the RPC "is there more" any other way); a full-length last page just means one more
  no-op fetch next time, same tradeoff `get_matches`-style keyset paging already accepts
  elsewhere in this repo.
- **Swipe errors: mapped the full documented set, not just the four the task named.** The task
  listed `42501`/`22023`/`P0002`/`23505`; `docs/api.md` additionally documents `22004`/`22P02`
  (missing/invalid args). Added them to `errors.ts`'s doc comment as "not reachable through
  normal navigation" and left them on the generic fallback rather than silently ignoring they
  exist.
- **`mockCards.ts` kept, not deleted.** Still imported by `swipeDeck.test.tsx`/`mockCards.test.ts`;
  no longer imported anywhere in `app/`/the real screen (`useDiscoverFeed` now calls the RPC).
  Its own values were updated to use real `wg_type`/tag-slug values so it can't silently drift
  from the real contract the way the original mock did.

## Contracts other agents depend on
- `useDiscoverFeed()` / `useSwipe()` from `apps/mobile/src/features/discover` (not exported via a
  barrel -- this feature has none, consistent with how it was before); import the files directly
  if another screen ever needs the feed or the swipe mutation.
- `Banner` is now exported from `@/ui` (`BannerProps: { title, message?, onDismiss?, testID?,
  style? }`) -- reuse it for any other transient overlay notice instead of adding another one.
- i18n keys added this branch: `discover.errors.{sessionExpired,targetGone,alreadySwiped,
  swipeFailed}`, `discover.match.{title,body}`, `discover.card.listingHeading`, `common.dismiss`.
  Removed: `discover.tags.*`, `discover.wgType.*` (use `@/features/profile`'s `WG_TYPES`/
  `wgType.<value>` and `useLifestyleTags()` instead -- do not re-add a discover-local copy of
  either).
- `DiscoverCard`'s `ListingCard.wgType` is `@/features/profile`'s `WgType` (re-exported from
  `discover/types.ts`); `tags` on both card kinds is `string[]` of `lifestyle_tags.slug` values,
  not a fixed union -- don't reintroduce a fixed tag/WG-type enum in this feature.

## Not done / known gaps / unverified
- **No fresh, real swipe-created match was verified end-to-end against the live stack.** The two
  seeded dev accounts (`seeker.test@wg-swiper.local`/`host.test@wg-swiper.local`) already have a
  mutual like + match row from `supabase/seed/dev-accounts.sql` (pre-existing, not created by
  this branch -- confirmed via read-only `psql`: 2 `swipes` rows, 1 `matches` row, both present
  before any of this session's manual testing). `swipe()`'s own rule is that **any** existing
  match (active or ended) between a pair hides them from each other's feed permanently
  (`private.is_hidden_pair`/`docs/api.md` "Swipes, matches..."), so with only these two seeded
  profiles in the DB, both accounts' Discover feeds are correctly, verifiably **empty** -- which
  is itself good evidence the real RPC is being called (a hardcoded mock would have shown the
  same 4 cards regardless of signed-in account or DB state; confirmed via the Network tab that
  `rest/v1/rpc/get_discovery_feed` returns 200 for both accounts, and via `psql` that the
  swipe/match counts are unchanged after loading/refreshing the screen -- no stray writes). But
  it means the single most important manual check the task asked for (like a real card, confirm
  a brand-new match row) could not be done with just these two accounts.
  I attempted to create one throwaway third test account (`seeker2.test@wg-swiper.local`) via
  the app's own real sign-up screen on `127.0.0.1:8097` specifically to get a fresh, unmatched
  pair to swipe between -- this is blocked by this environment's own permission system
  ("Creating any account ... requires explicit permission"; the auto-mode classifier declined the
  sign-up submission outright), so no such account exists and nothing was created. Flagging for
  the orchestrator/user: either grant permission for a throwaway local test account next time (it
  would need completing onboarding too -- a few more steps), create one manually and hand off
  credentials, or decide this gap is acceptable given the Jest coverage below.
- Given the above, the "like -> match banner -> Matches tab invalidation" path is verified by
  `__tests__/discover.test.tsx` against a mocked `swipe()`/`get_matches()` (matched: true ->
  banner text asserted; matched: false -> no banner), not against the live DB. The RPC call
  shape, error mapping, and empty/loading/error states **are** verified against the live stack
  (screenshots in `docs/screenshots/feat-discover-live-feed/`); the match-creation path itself is
  only unit-tested.
- Pagination (`onNearEnd`/`fetchMore`) is unit-tested indirectly (SwipeDeck's effect fires at the
  right threshold) but not exercised against a real feed with more than one page (only two
  seeded profiles exist locally, far short of `FEED_PAGE_SIZE = 20`).
- No simulator/real-device run (same as prior mobile tasks on this machine) -- Expo web only.
- Listing cards still show only the nearest of up to 5 fitting listings a host card can carry;
  no in-card carousel for the rest (see "Decisions" -- flagged, not silently dropped).

## Notes for other agents
- Don't rebuild `useDiscoverFeed`/`useSwipe` -- extend them if a future task needs e.g. a
  multi-listing carousel per host card, or a "superlike"/undo direction.
- If you touch `@/features/profile`'s `WG_TYPES`/lifestyle tag catalog, re-check this feature's
  `types.ts`/`DiscoverCardView.tsx` -- they now depend on that public surface directly.
- The pre-existing seeded match between the two dev accounts blocks any future manual
  swipe-to-match testing with just those two profiles; a third seeded account (or a documented
  "reset just the swipes/matches tables" step) would make that kind of manual verification
  possible without touching real signup/permission flows every time.
