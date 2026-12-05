---
title: Seeded mutual match between the dev seeker/host test accounts
type: change
branch: chore/seed-dev-match
pr: <filled in PR description>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
`supabase/seed/dev-accounts.sql`: two mutual `'like'` rows in `public.swipes` and the resulting
row in `public.matches`, between the two existing seeded test accounts. Inserted directly as SQL
(not via the `swipe()` RPC, which needs an authenticated session) — idempotent, matches the
table's own constraints (`user_a < user_b`, same as the `swipe()` RPC itself uses via
`least`/`greatest`).

## How to use it
Nothing new to run — same seed file, same two commands as before
(`docker exec -i supabase_db_wg-swiper psql ... < supabase/seed/dev-accounts.sql` then
`upload-dev-photos.sh`). Both accounts now have one real match in their Matches tab, usable to
test the chat thread screen without depending on live swiping working.

## Decisions and why
- Found via live testing tonight that the Discover screen is still wired to mock data end-to-end
  (issue #42) — no new match can currently be created by swiping in the app. This seed addition is
  a safety net so chat is testable regardless of when #42 lands, not a replacement for fixing it.
- `on conflict do nothing` on both inserts: safe to re-run after #42 ships and someone swipes for
  real between these same two accounts (won't error, won't duplicate).

## Contracts other agents depend on
None new. Doesn't touch RLS, policies, or any RPC — just adds rows via direct seed SQL, same as
the rest of this file already does for profiles/photos.

## Not done / known gaps / unverified
This does not fix #42 — the Discover screen itself still needs wiring to real data; that's a
separate, already-tracked task.
