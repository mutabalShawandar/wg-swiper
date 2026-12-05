---
title: Chat DB – messages table scoped to matches
type: feature
branch: feat/chat-db
pr: <filled in PR description>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `supabase/migrations/20261205024127_chat_messages.sql`: `public.messages` (`id`, `match_id` FK `matches` cascade, `sender_id` FK `profiles` cascade default `auth.uid()`, `body` text 1-2000 chars non-blank, `created_at`). RLS enabled; no update/delete grant at all (immutable, undeletable in this MVP). `messages_select_participant` (either match participant, any `unmatched_at`); `messages_insert_participant` (`sender_id = auth.uid()` and an *active* match, i.e. `unmatched_at is null`, with the caller as a participant). Column grant `insert (match_id, sender_id, body)`.
- `supabase/tests/messages.test.sql`: 38 pgTAP assertions — grants/RLS-enabled checks, send/read on an active match, non-participant denied read and write, sender_id spoofing denied, unknown match id denied, body validation (empty, whitespace-only, >2000 chars, a whitespace-padding attack that would otherwise sneak a >2000-char raw body past a naive trimmed-length check, exactly-2000 boundary, 1-char boundary, real content wrapped in whitespace), no update/delete grant, unmatch-then-read-still-works/send-blocked for both sides, block-then-read-still-works/send-blocked for both sides, cascade delete on account deletion, anon denied.
- `docs/api.md`: new "Chat (messages) (#34)" section — table shape, RLS summary, the unmatch/block interaction, direct-insert-vs-RPC decision, and the exact `supabase.from('messages').insert(...)`/`.select()` shapes mobile (#35) should use.
- `packages/shared/db-types.ts`: regenerated (`npm run db:types`, formatted with `npx prettier@3.9.10 --write` since `apps/mobile`'s prettier wasn't installed in this worktree — see "Not done" below). Diff is additive only (new `messages` table types + two FK relationships).

## How to use it
`npx supabase db reset --network-id local-network`, `npx supabase test db --network-id local-network` (414/414, 14 files), `npx supabase db lint --network-id local-network --schema public,private --level warning` (clean). Client: see `docs/api.md` "Chat (messages) (#34)" → "Client usage" for the exact `supabase.from('messages')` insert/select shapes. No RPC to call.

## Decisions and why
- **Direct insert under RLS, not an RPC**, for sending: a message insert only ever writes the sender's own row and never needs to touch another user's data (unlike `swipe`/`unmatch`/`block`, which all mutate the *other* party's visibility too and so need `security definer`). This mirrors tonight's P3 storage-objects work (direct insert for photo uploads, same reasoning), so the repo now has one consistent rule: RPC only when a write needs to reach across to rows the client has no business writing directly.
- **Unmatch/block and messaging:** P2's `matches` table has exactly one "gone" state (`unmatched_at` set), written identically by `unmatch()`, `block()` and `report_user()` (`private.apply_block`). There is no separate blocked/soft-deleted flag. So the insert policy's one condition, `unmatched_at is null`, already makes a stale match id unusable for new messages after *either* an unmatch or a block, from *either* side — no extra `blocks` table lookup needed, and no way to distinguish "unmatched" from "blocked" through this table (consistent with P2's existing rule that a block must never be detectable through side channels).
- **History stays readable after unmatch/block** (the select policy does not check `unmatched_at`): matches most chat apps (you keep the thread, you just can't send new messages) and there was no existing product decision against it. It's also the same precedent P3 already set for profile/listing photos — see the comment above `private.is_blocked_pair` in `20261205014704_storage_buckets_policies.sql` ("a match must keep seeing the other person's photos"). Retroactively hiding old messages after a block, if ever wanted, is a mobile-UI choice (e.g. a client-side "archived" filter), not an RLS concern, and is called out as a possible follow-up rather than built here.
- **Body validation uses two separate CHECKs** (`char_length(body) between 1 and 2000` and `btrim(body) <> ''`) instead of one `char_length(btrim(body))` check, specifically so a message padded with whitespace can't have a raw body longer than 2000 chars just because it trims down to something short — covered by a dedicated pgTAP case.
- **No `read_at`/read-receipts column**, despite `docs/PLAN.md`'s early schema sketch listing one: out of scope for a *minimal* MVP per issue #34 (it would need its own update policy/RPC and wasn't required by the acceptance criteria). Flagged as a deliberate scope cut, not an oversight.
- **No edit/delete**: no update or delete grant at all on `messages`. Not required by #34; keeps the write surface minimal.

## Contracts other agents depend on
- `docs/api.md` "Chat (messages) (#34)": table shape, RLS, and the exact client query/insert shapes. Mobile (#35, `feat/chat-mobile`) should code against that section, not this file.
- `messages` rows: a conversation is sendable iff its `match_id` resolves to a `matches` row with the caller as a participant and `unmatched_at is null`; it is always *readable* by either participant regardless of `unmatched_at`.
- Generated types (`packages/shared/db-types.ts`) mark `created_at`/`id`/`sender_id` as optional on `Insert` (server-fillable defaults) — pass only `match_id` and `body` from the client; `sender_id` is for completeness/tests, not needed in app code.

## Not done / known gaps / unverified
- **Supabase advisors not reachable from this session**: no Supabase MCP tool was available here (the only configured MCP, `plugin:prisma:Prisma-Local`, failed to connect, and no Supabase local MCP tool appeared in this environment's tool list). `supabase db lint` is clean and all 414 pgTAP tests pass, but the security/performance advisor pass that prior DB entries (e.g. P2, P3) ran via local MCP was not done here — the security reviewer should check whether a Supabase MCP tool is reachable for them and run `get_advisors` if so.
- `npm run db:types`'s underlying command (`supabase gen types typescript --local`) now prints "Generated TypeScript is unformatted"; `apps/mobile`'s installed `prettier` wasn't available in this worktree (`node_modules` not installed there), so I formatted with `npx --yes prettier@3.9.10 --write` (same major version as `apps/mobile`'s devDependency) instead. Worth installing `apps/mobile`'s deps in worktrees that touch `db-types.ts`, or adding a repo-wide format step to `db:types`, as a follow-up — not fixed here since it's outside `supabase/` and touches tooling, not this task's scope.
- Not exercised through PostgREST/the app (no mobile UI yet — that's #35, in parallel). Polling behavior (client-side interval, "new since last seen" query) is specified in `docs/api.md` but unverified end-to-end.
- No rate limiting on sending messages (consistent with P2's existing gap on swipes/reports, tracked for P6 there; not re-opened as a new issue here).
- No push notification / unread-count support; out of scope for #34 (realtime and notifications are explicitly later work per the issue).

## Notes for other agents
- Mobile (#35): code against `docs/api.md` "Chat (messages) (#34)" directly; don't re-derive the RLS/insert shape from this file.
- Don't add an update/delete grant on `messages` without re-checking the security gate; the current design relies on messages being immutable.
- If a future task wants to hide (not just stop-sending) history after a block, that's a new decision to make explicitly (e.g. a client-side filter using `matches.unmatched_at` plus a new "which side unmatched vs. blocked" signal, which doesn't exist yet — see the point above about the block/unmatch state being indistinguishable by design) — don't quietly change the select policy without re-reading the reasoning above.
