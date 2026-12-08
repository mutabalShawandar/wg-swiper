---
title: upload-dev-photos.sh JSON parsing fixed for pretty-printed `supabase status`
type: fix
branch: fix/upload-dev-photos-json
pr: <filled in on PR creation>
status: done
date: 2026-12-08
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
`supabase/seed/upload-dev-photos.sh`: swapped the two `grep -o '"KEY":"value"'` extractions
(no-space pattern) for `sed` patterns tolerating optional whitespace around the colon.

## How to use it
Unchanged usage (`bash supabase/seed/upload-dev-photos.sh` after `dev-accounts.sql`); it just
actually works now regardless of whether the installed Supabase CLI's `status -o json` output is
compact or pretty-printed.

## Decisions and why
- `supabase status -o json` on the currently-installed CLI version (3.0.0) pretty-prints with
  `"KEY": "value"` (space after the colon). The old `grep -o '"API_URL":"[^"]*"'` pattern required
  no space, so it silently matched nothing; both `API_URL` and `SERVICE_ROLE_KEY` came back empty,
  and the script's own `set -euo pipefail` exited before reaching its explicit "could not read"
  error message — so the failure was completely silent (no stdout, no stderr), easy to miss.
- Fixed with `sed -n 's/.*"KEY"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p'` instead of
  `grep -o | cut`, since it tolerates both formats without needing to detect which one `supabase`
  emitted.

## Contracts other agents depend on
None new — same script, same usage, same env var names.

## Not done / known gaps / unverified
- Verified against the currently-installed Supabase CLI (3.0.0) only; not tested against a CLI
  version that goes back to fully compact JSON output (should still work, since the pattern
  tolerates zero-or-more whitespace, but wasn't separately exercised).
- Discovered while applying the full dev seed (`dev-accounts.sql` + `upload-dev-photos.sh` +
  `supabase/seed/dev-bulk-seed-nrw.sql` from #61/#62) during a live demo session, not from a bug
  report.

## Notes for other agents
If `upload-dev-photos.sh` (or any future script reading `supabase status -o json`) ever silently
produces empty variables again, suspect the same pretty-vs-compact JSON formatting mismatch first.
