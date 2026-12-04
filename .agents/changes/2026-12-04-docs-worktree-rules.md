---
title: Worktrees inside the repo, cleanup rule, review follow-ups
type: change
branch: docs/worktree-rules
pr: https://github.com/mutabalShawandar/wg-swiper/pull/5
status: done
date: 2026-12-04
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `CLAUDE.md`, `.gitignore`, `docs/PLAN.md`: worktrees now live in gitignored `.worktrees/<branch-name-with-dashes>` inside the repo (was `../wg-swiper-worktrees/`). A worktree is deleted as soon as its branch is merged/closed, it is clean and pushed, and nothing uses it.
- `CLAUDE.md`: committed secrets must be rotated, not just removed.
- `.agents/templates/entry.md`, `.agents/README.md`, `CLAUDE.md`: entries hold env var names only; `INDEX.md` lines go through a reviewed `docs/…` PR, never a direct commit to `main`.
- `docs/PLAN.md`, `docs/local-dev.md`: cloud MCP against prod limited to `docs,development` (no prod personal data via MCP); local stack on loopback by default (verified: no MCP auth, binds `0.0.0.0`); prod checklist says never expose schema `private`.
- `.agents/INDEX.md`: lines for the supabase setup and mobile scaffold entries.

## How to use it
```
git worktree add .worktrees/feat-x -b feat/x main
# after merge:
git worktree remove .worktrees/feat-x && git worktree prune && git branch -D feat/x
```
Windows "Filename too long" on removal: only for a path under `.worktrees/`, after re-checking it is clean and pushed, delete it with Node's `fs.rmSync` (exact command in `CLAUDE.md`), then `git worktree prune`.

## Decisions and why
- Worktrees inside the repo keep each project self-contained; `.gitignore` keeps them out of commits.
- INDEX lines via a reviewed PR closes the "unreviewed commit on main" gap from PR #1's review.

## Contracts other agents depend on
- Worktree path: `.worktrees/<branch-name-with-dashes>`. Root-level tools must ignore `.worktrees/`.
- Privileged DB functions live in schema `private` (see `docs/api.md`).

## Not done / known gaps / unverified
- Root `package.json` `db:start` still runs plain `supabase start` (binds `0.0.0.0`); switching it to the loopback network needs a cross-platform script, left for a follow-up.
- Whoever adds `.easignore` (it replaces `.gitignore` for EAS uploads), npm workspaces or Metro `watchFolders` must exclude `.worktrees/`.
- Root-level tool configs don't exist yet; whoever adds a root ESLint/Jest/TS config must exclude `.worktrees/`.
- The project `.mcp.json` in the working copy is still untracked and not least-privilege; WP 0.4 should replace it per `docs/PLAN.md`.
- Follow-ups from PR #3's review not done here (need a migration): lock `birthdate` after onboarding or change it via RPC; revoke PUBLIC execute on `public.set_updated_at`.

## Notes for other agents
- Never create worktrees outside the project folder.
