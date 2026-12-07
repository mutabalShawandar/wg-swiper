---
title: CLAUDE.md untracked from the public repo
type: change
branch: chore/untrack-claude-md
pr: https://github.com/mutabalShawandar/wg-swiper/pull/56
status: done
date: 2026-12-07
security: SAFE @ 03fbdbe
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `git rm --cached CLAUDE.md`: removed from git tracking going forward. The file itself is kept
  on disk (not deleted) and is now listed in `.gitignore` alongside `NIGHT_SUMMARY.md` (an
  owner-only session log that was already untracked).
- No content change to CLAUDE.md's instructions — only its tracking status changed.

## How to use it
- `CLAUDE.md` still exists locally in the main checkout and must be **manually copied into any
  new worktree** (`git worktree add` won't bring an untracked file along, since it only
  checks out tracked content at the branch tip). Copy it right after creating a worktree, before
  starting work there, e.g. `cp CLAUDE.md .worktrees/<name>/CLAUDE.md`.
- If CLAUDE.md's instructions ever need to change, edit the local file directly — there is no PR
  for that anymore (it's no longer under version control at all).

## Decisions and why
- Repo owner's explicit instruction: nothing in `CLAUDE.md` should be linked to or visible from
  the GitHub repo. (A prior overnight session had already started this — staged the deletion
  locally in the main checkout — but never committed/pushed it; this PR formalizes it properly
  through the branch/PR/review gate instead of leaving it as an uncommitted local change.)
- Still went through a worktree + PR + security review, even though the change is "remove this
  file from the gate's own enforcement" — the process applies to itself.

## Contracts other agents depend on
- None changed. `CLAUDE.md`'s *content* and rules are unchanged; only how it's distributed is
  different.

## Not done / known gaps / unverified
- Nothing automatically keeps future worktrees' local `CLAUDE.md` copies in sync with each other
  if the file is hand-edited in one checkout only. There's no tooling for this — it's a manual
  copy step now, flagged here so nobody assumes git still does it.
- A fresh clone of this repo (e.g. CI, a new contributor) will **not** have `CLAUDE.md` at all.
  That's the intended outcome, not a bug, but worth knowing if CI or docs ever start to assume
  its presence.

## Notes for other agents
- Don't try to "fix" a missing `CLAUDE.md` in a fresh clone by re-adding it to git — that's the
  opposite of this decision. If you don't have a local copy, ask the repo owner for one.
