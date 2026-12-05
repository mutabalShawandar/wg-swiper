---
title: P4 mobile — matches list and chat thread (polling)
type: feature
branch: feat/chat-mobile
pr: <filled in when opened>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `apps/mobile/app/(tabs)/matches.tsx` replaced by a nested stack: `matches/_layout.tsx`
  (Stack with `index` headerless, `[matchId]` keeping its own header), `matches/index.tsx`
  (re-exports `MatchesScreen`), `matches/[matchId].tsx` (reads `matchId`/`otherName` params,
  hides the Tab navigator's own header for this one screen via
  `navigation.getParent()?.setOptions({ headerShown: false })` so only the Stack's back-button
  header shows, restored on unmount; renders `ThreadScreen`).
- `apps/mobile/src/features/matches/`: `api.ts` (`fetchMatches` via `get_matches()` RPC,
  `signMatchPhotoUrls` for the first photo of each match), `useMatches.ts` (TanStack Query hooks),
  `types.ts` (`Match`), `MatchesStates.tsx` (loading/error/empty), `MatchRow.tsx` (tappable row,
  navigates to `/(tabs)/matches/[matchId]`), `MatchesScreen.tsx` rewritten from the P2 placeholder
  to real data, `index.ts` barrel.
- `apps/mobile/src/features/chat/` (new feature): `types.ts` (`ChatMessage`), `schema.ts`
  (`sendMessageSchema`, zod: body trimmed, 1-2000 chars), `api.ts` (`fetchMessages`,
  `sendMessage` — direct `supabase.from('messages')` calls, no RPC), `useMessages.ts` (polling
  query, `MESSAGE_POLL_INTERVAL_MS = 4000`), `useSendMessage.ts` (mutation, invalidates on
  success), `format.ts` (message timestamp), `MessageBubble.tsx` (mine vs. other person, color +
  alignment + accessibility label), `ThreadStates.tsx`, `SendButton.tsx`, `ThreadScreen.tsx`
  (message list, compose row, always-visible even in loading/error states), `index.ts` barrel.
- DE/EN strings: `matches.*` and `chat.*` namespaces added to both `src/i18n/de.json` and
  `en.json` (key-parity test already covers this).
- Tests: rewrote `__tests__/matches.test.tsx` (list, empty, error, tap-to-navigate with a mocked
  `useRouter`); added `__tests__/chatThread.test.tsx` (loading/empty, error, sender
  distinction via accessibility-label prefix regex, empty-body validation, a successful send).
  `__tests__/chat.test.tsx` (the unrelated "chat" **tab** placeholder, P0 scaffold) is untouched
  and still passes — see "Decisions" for why there are two different "chat" things in this repo.
- Screenshots (Expo web, local dev stack): `docs/screenshots/feat-chat-mobile/matches-list.jpg`,
  `thread.jpg`, `thread-after-send.jpg`.

## How to use it
- `import { MatchesScreen, useMatches } from '@/features/matches'`.
- `import { ThreadScreen, useMessages, useSendMessage, sendMessageSchema } from '@/features/chat'`.
- Navigate to a thread: `router.push({ pathname: '/(tabs)/matches/[matchId]', params: { matchId, otherName } })`
  (see `MatchRow.tsx`).

## Decisions and why
- **Two tabs named "chat"-ish, kept separate.** The P0 scaffold already has both a `matches` tab
  and a `chat` tab (both placeholders). Issue #35 only asked to extend "whatever matches
  tab/placeholder already exists" and open a thread from it, so that's what this branch does; the
  `chat` *tab* (`app/(tabs)/chat.tsx`) is untouched and still shows its P0 placeholder. The new
  `src/features/chat` *feature folder* is about the messages domain (thread UI, polling, send),
  not about that tab — a route under the `matches` tab imports from it. Left as-is rather than
  guessing a product decision (e.g. merging the two tabs, or moving the list under `chat`
  instead) that issue #35 didn't ask for; flagging for the orchestrator/product owner to decide
  before the next chat-related task.
- **Nested stack instead of touching the navigation root.** A thread screen needs a back button
  and a per-match header title, which would normally mean editing `app/_layout.tsx`'s
  `Stack.Protected` list or `(tabs)/_layout.tsx`'s `screenOptions` — both out of bounds per
  CLAUDE.md ("navigation root"). Instead, `matches/` is a self-contained nested Stack
  (`(tabs)/matches/_layout.tsx`), and the one remaining conflict (the Tab navigator's own header,
  which would otherwise double up with the Stack's) is resolved from inside
  `matches/[matchId].tsx` via `navigation.getParent()?.setOptions(...)` — a normal React
  Navigation API call from a leaf screen, not a change to any shared layout file. No root file
  was touched.
- **Polling is mount-based, not true tab-focus-based.** The issue asks to poll "while a thread
  screen is focused". This repo's installed `expo-router` (~58.0.30) does not vendor
  `@react-navigation/native` as a loose dependency (confirmed: no `@react-navigation/*` package
  under `node_modules` at all), so `useIsFocused`/`useFocusEffect` aren't available. TanStack
  Query's `refetchInterval` already stops automatically when the last observer unmounts, and
  since the thread is only reachable by a stack push (pop unmounts it), mount/unmount gives the
  same practical result for this screen. Documented in `useMessages.ts`; worth revisiting if a
  future change keeps the thread mounted across tab switches (e.g. if someone later adds
  realtime or a persistent mini-player-style header).
- **Placeholder contract used, but cross-checked against the real thing.** `feat/chat-db`
  (#34) hadn't opened a PR or touched `docs/api.md` when this branch started (`git log` on
  `.worktrees/feat-chat-db` showed no commits past `main`). Built against the issue's documented
  placeholder (`messages`: id, match_id, sender_id, body, created_at; direct insert; RLS scoped
  to participants; body <= 2000 chars). While finishing up, the shared local Supabase DB already
  had a real `messages` table (the other task's `db reset` had run against the shared stack) —
  confirmed via `psql \d public.messages`: it matches the placeholder almost exactly, with one
  extra condition this code doesn't need to replicate client-side: the insert RLS policy also
  requires the match to be active (`unmatched_at IS NULL`); sending to an ended match will come
  back as a generic RLS error, which `ThreadScreen` already surfaces via `chat.sendError`. Since
  #34 still hadn't documented `docs/api.md` or opened a PR, this PR still ships against the
  placeholder as instructed, not the live schema — **whoever lands #34's PR should double check
  this feature still matches** (it should, since they match already) and update this file's
  "Contracts" section / `docs/api.md` accordingly.
- **Signed photo URLs duplicated, not imported.** `src/features/matches/api.ts` has its own
  2-line `signMatchPhotoUrls` (bucket `profile-photos`, same TTL convention as
  `src/features/profile/hooks.ts`) instead of importing the `profile` feature's version —
  CLAUDE.md: features share via `src/ui`/`src/lib`, not each other's internals.

## Contracts other agents depend on
- `messages` table shape used by this branch (placeholder, see above):
  `id uuid, match_id uuid, sender_id uuid, body text (1-2000 chars, trimmed), created_at timestamptz`.
  Client never sends `sender_id` (expected to default server-side to `auth.uid()`, same
  convention as other owner columns in `docs/api.md`).
- i18n keys added: `matches.{loading,error.title,error.retry,empty.title,empty.body,item.title,
  item.subtitle,item.photo,item.accessibilityLabel}` and `chat.{loading,error.title,error.retry,
  empty.title,empty.body,input.label,input.placeholder,input.send,sendError,
  validation.bodyRequired,validation.bodyTooLong,message.fromYou,message.fromOther}`.
- Route: `/(tabs)/matches/[matchId]` with params `matchId` (uuid) and `otherName` (display name,
  used only for the header/compose context, not re-fetched).

## Not done / known gaps / unverified
- **Real-device/simulator run: not done** (no simulator on this machine, same as prior mobile
  tasks). Verified only via Expo web + the local Supabase stack (see screenshots).
- **No realtime subscription** — polling only, per issue scope. Poll interval is a fixed 4 s;
  not configurable, no backoff.
- **No read receipts, typing indicators, pagination, or image/attachment messages** — out of
  scope for this MVP per the issue.
- **Pre-existing bug found, not fixed here (out of this branch's scope):**
  `src/features/auth/api.ts`'s `ownProfileSchema` uses `z.string().uuid()` (zod v4, strict
  RFC4122). The local dev seed accounts (`supabase/seed/dev-accounts.sql`, from PR #27) use
  non-RFC4122 placeholder ids (`aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`,
  `bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb` — version/variant nibbles aren't valid), so signing in
  as either seed account on `main` as it stands today fails with "Your profile could not be
  loaded." `authGuard.test.tsx` doesn't catch this because its mock session uses an RFC4122-valid
  id. This would affect *any* feature validating profile/match/message ids with `.uuid()| against
  the seeded accounts, not just chat. Discovered while taking this PR's screenshots; worked
  around locally and reverted (not shipped in this diff) by temporarily relaxing `.uuid()` to
  `.min(1)` in three files, signing in, then reverting before committing. Recommend either
  switching zod's check to a looser UUID shape, or regenerating the seed file with proper v4
  UUIDs — orchestrator's call since it touches shared seed data other tasks also rely on.
- Signed photo URLs for the match list's avatar: implemented and wired, but the seeded dev
  accounts' photos didn't visibly render in this session's screenshots (placeholder avatar
  shown instead); not investigated further since it isn't part of issue #35 and doesn't block it
  (the `Photo`/`Avatar` component already handles a missing/failed image gracefully).

## Notes for other agents
- Reuse `MatchRow`'s navigation pattern (`router.push({ pathname: '/(tabs)/matches/[matchId]',
  params: {...} })`) if another screen needs to deep-link into a thread.
- Don't rebuild the matches list or thread UI — extend `src/features/matches` /
  `src/features/chat` instead.
- If you pick up #34 (chat-db) landing: re-read "Contracts" above, confirm the real
  `docs/api.md` entry still matches this branch's `src/features/chat/api.ts` and
  `src/features/matches/api.ts` zod schemas, and update both if not.
- If you pick up account deletion or the storage-cleanup follow-up (#28): the pre-existing
  dev-seed UUID bug noted above will also need fixing before those seed accounts are usable for
  manual testing in the browser.
