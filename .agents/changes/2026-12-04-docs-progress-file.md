---
title: PROGRESS.md and the "always save progress" rule
type: change
branch: docs/progress-file
pr: https://github.com/mutabalShawandar/wg-swiper/pull/12
status: done
date: 2026-12-04
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `PROGRESS.md` (repo root): phase, done PRs, in-progress tasks with branch/worktree, next steps, blockers.
- `CLAUDE.md` + `docs/local-dev.md`: containers (`supabase start`/`stop`, `docker compose up`) start only from the main checkout, never from a worktree; worktrees only `db reset --network-id local-network` and `test db` against the running stack.
- `CLAUDE.md`: new "Progress file" section; intro points to `PROGRESS.md`; agents push work in progress early; definition of done includes `PROGRESS.md` after merge.

## How to use it
Read `PROGRESS.md` first in every session. The orchestrator updates it at session start/end and whenever a task starts, stops, gets blocked or merges, via a `docs/progress-…` PR.

## Decisions and why
- Only the orchestrator edits `PROGRESS.md`, so parallel task branches never conflict; agents report progress in their PR and `.agents/` entry.
- Agents commit and push work in progress early: the P1 agents lost their session with all work uncommitted (recovered only because the worktrees survived).

## Contracts other agents depend on
- File path: `PROGRESS.md` at repo root.

## Not done / known gaps / unverified
- Every `PROGRESS.md` update needs a reviewed PR, which is slow for small updates; batching with `INDEX.md` lines is allowed.

## Notes for other agents
- Don't edit `PROGRESS.md` from a task branch.
