---
title: db-start.js exits 0 if npx fails to spawn
type: fix
branch: fix/db-start-exit-code
pr: <filled in PR description>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
`scripts/db-start.js`: the final `process.exit(start.status ?? 0)` changed to
`process.exit(start.status ?? 1)`. `spawnSync` returns `status: null` when the child process never
spawned at all (e.g. `npx` not on `PATH`), not just when it spawns and exits non-zero. The old code
collapsed that case to exit 0, so `npm run db:start` could report success even though Supabase
never started.

## How to use it
No change in normal use (`npm run db:start` behaves identically whenever `npx` actually runs).

## Decisions and why
Flagged as a non-blocking nit in PR #32's security review; fixing it now as its own tiny tracked
change rather than leaving it to drift, per CLAUDE.md's security-gate note that findings are never
silently waived.

## Contracts other agents depend on
None.

## Not done / known gaps / unverified
None — this is a one-line, fully self-contained fix.
