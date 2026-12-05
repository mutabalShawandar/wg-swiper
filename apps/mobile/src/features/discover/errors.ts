/**
 * Maps a `swipe()` failure to an i18n key (see `docs/api.md` "swipe" error table and
 * `supabase/migrations/20261204115400_swipe_match_safety_rpcs.sql`). Mirrors the shape of
 * `@/features/chat`'s `sendMessageErrorKey`: a narrow set of codes a real user can actually hit
 * through the UI get a specific message, everything else falls back to the generic one.
 *
 * - `42501`: not authenticated, or onboarding not finished. The discover tab is only reachable
 *   once onboarding is done (session guard in `app/_layout.tsx`), so in practice this means the
 *   session expired mid-swipe.
 * - `P0002`: the target is no longer swipeable -- already matched (incl. by a swipe just sent
 *   from another device/tab), blocked by the caller, or (rarely) gone. All read the same to the
 *   swiper, so one message covers them.
 * - `23505`: a repeat swipe, e.g. a double-tap landing before the deck advanced, or this card
 *   being re-shown from a stale page.
 * - `22023`/`22004`/`22P02` (self-swipe, missing/invalid args): not reachable through normal
 *   navigation, so they fall back to the generic message too.
 */
export function swipeErrorKey(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === '42501') return 'discover.errors.sessionExpired';
  if (code === 'P0002') return 'discover.errors.targetGone';
  if (code === '23505') return 'discover.errors.alreadySwiped';
  return 'discover.errors.swipeFailed';
}
