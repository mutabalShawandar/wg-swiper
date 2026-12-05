---
title: Dev seed accounts use real v4 UUIDs instead of non-RFC4122 placeholders
type: fix
branch: fix/seed-account-uuids
pr: <filled in PR description>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
`supabase/seed/dev-accounts.sql` and `supabase/seed/upload-dev-photos.sh` (from PR #27): the three
hand-written placeholder ids (`aaaaaaaa-aaaa-aaaa-aaaa-...`, `bbbbbbbb-bbbb-...`, `cccccccc-cccc-...`
— seeker profile, host profile, host's listing) replaced 1:1 with real `crypto.randomUUID()` v4
UUIDs, everywhere they appeared (auth.users/auth.identities ids, profile/listing FKs, storage object
paths). No other content changed.

## How to use it
Same as before: `docker exec -i supabase_db_wg-swiper psql -U postgres -d postgres <
supabase/seed/dev-accounts.sql` then `bash supabase/seed/upload-dev-photos.sh`, after a fresh
`db reset`. Login credentials are unchanged (`seeker.test@wg-swiper.local` /
`host.test@wg-swiper.local`, same password).

## Decisions and why
- Fixed the seed data, not the validation: the mobile app's `z.string().uuid()` checks are correct
  and should stay strict (real Supabase Auth user ids are always proper v4 UUIDs) — the seed data
  was the thing that was wrong, an artifact of writing memorable placeholder ids by hand.

## Contracts other agents depend on
The two seeded account emails/password are unchanged. Only the underlying ids changed — nothing
should have hardcoded the old placeholder ids anywhere else (grepped the repo to confirm: only
these two files referenced them).

## Not done / known gaps / unverified
Did not re-run the full pgTAP suite (this seed file isn't part of `db reset`/`test db` by design,
so it's untouched by that). Manually verified end-to-end: applied to the live local stack, signed
in as the seeker account via Expo web, confirmed the profile loads and the discovery feed renders
real data (previously failed with "Your profile could not be loaded").

## Notes for other agents
If you ever need a third/fourth seeded test account, generate real UUIDs
(`node -e "console.log(crypto.randomUUID())"`) rather than a memorable placeholder pattern.
