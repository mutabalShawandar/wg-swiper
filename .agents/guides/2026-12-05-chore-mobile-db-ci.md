---
title: GitHub Actions CI (mobile + database jobs)
type: guide
branch: chore/mobile-db-ci
pr: <filled in after opening the PR>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `.github/workflows/ci.yml` (new; `.github/` didn't exist before this task). Triggers on `pull_request` against `main` and `push` to `main`. Top-level `permissions: contents: read` (no job needs more; nothing pushes, comments, or calls an API beyond reading the checkout).
- Two independent jobs, both `ubuntu-latest`:
  - **`mobile`** (`working-directory: apps/mobile`): checkout → `actions/setup-node` (Node 22, npm cache keyed on `apps/mobile/package-lock.json`) → `npm ci` → `npm run lint` → `npm run typecheck` → `npm test -- --ci` → `npm audit --omit=dev --audit-level=high` (per issue #16's own suggestion, added as its own step, last in the job so lint/typecheck/test still run and report even though audit currently fails).
  - **`database`**: checkout → `supabase/setup-cli` (no `version` input, see below) → `supabase start` → `supabase db reset` → `supabase test db` → `supabase db lint`. Runs from repo root (default `GITHUB_WORKSPACE`), which is where `supabase/config.toml` lives, same as the local `db:*` npm scripts.
- All third-party actions pinned to a full commit SHA with the release tag as a trailing comment (checked each tag's ref via `gh api repos/<owner>/<repo>/git/refs/tags/<tag>` to confirm the SHA is real, not invented):
  - `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` (`v7.0.1`)
  - `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` (`v7.2.0`)
  - `supabase/setup-cli@689adcfb80d947100a1eab127289b97d1fb07b13` (`v3.2.0`)
- No files were needed beyond `.github/workflows/ci.yml`: no root `.env.example` (nothing at the repo root needs env vars to run CI - see below), no root lint/format config changes (there isn't one; see below), `apps/mobile/package.json` untouched (CI calls `npm run lint` / `typecheck` / `test` and `npm audit` directly, all of which already exist as scripts or plain CLI commands - no new script was needed).

## How to use it
- Runs automatically on every PR opened/updated against `main`. No setup, no secrets, no repo configuration needed - it's self-contained.
- To add a check: add a step to the relevant job, or a new job, following the same pin-and-least-privilege pattern.
- To bump the Supabase CLI version used in CI: bump the root `supabase` devDependency (`package.json`/`package-lock.json`); the action reads the version from the root lockfile when no `version` input is given, so CI and local dev track the same CLI version automatically (verified in the action's own README, not by running it - see "Not done" below).
- `npm audit --omit=dev --audit-level=high` currently fails (pre-existing `cross-spawn`/`ws` advisories per issue #16) - this is expected until #16 lands; it's not a sign this workflow is broken.

## Decisions and why
- **No `--network-id local-network` in the `database` job** (unlike the local `db:*` npm scripts, which all pass it). Read `docs/local-dev.md`'s "Loopback-only network" and "Local MCP" sections before deciding this: the flag exists because a plain `supabase start` binds its ports to `0.0.0.0` and the local MCP endpoint has no auth, so on a dev machine that's reachable by other devices on the same LAN/coworking Wi-Fi, or by another local process, unless the stack is loopback-bound. A GitHub-hosted runner is a single-tenant, ephemeral VM: nothing else is on its network, it isn't reachable from the internet inbound, and it's destroyed after the job - there's no "other device on the LAN" and no "shared local stack" (unlike worktrees on a dev machine, each CI job gets its own fresh runner, so there's nothing to protect from a second `supabase start`). The reasoning behind the flag doesn't transfer, so it was left out rather than copied by habit. If this reasoning is ever found to be wrong (e.g. GitHub changes runner network isolation guarantees), add the flag back and create the network first, matching `scripts/db-start.js`.
- **No `version` input to `supabase/setup-cli`.** Checked the action's README: omitting `version` makes it read the `supabase` package version out of a root lockfile (`package-lock.json` here), falling back to `latest` only if none is found. The root `package-lock.json` already pins `supabase` (`^3.0.0` in `package.json`, resolved to `3.2.0` in the lockfile at the time of writing), so this keeps CI on the same CLI version as local dev without hand-maintaining a second version number in the workflow.
- **Audit step is a real, failing step, not `continue-on-error`.** The task and issue #9/#16 are explicit that this PR shouldn't wait on #16, and that the step failing now is expected, not a bug to silence. Making it non-blocking would defeat the point of adding it (per #16: "so new ones are caught").
- **No root `.env.example` added.** Checked: root `package.json`'s `db:*` scripts shell out to `docker` and `supabase` directly with no env var inputs; the only env vars documented anywhere at the root level are the optional `SUPABASE_AUTH_EXTERNAL_*` ones for enabling Apple/Google auth locally (`docs/local-dev.md`), which are opt-in, not required for `supabase start`/`db reset`/`test db`/`db lint`, and already named (not valued) in that doc. CI needs none of them. Inventing a root `.env.example` with nothing to put in it would be noise, so it was skipped per the task's own instruction not to invent one if nothing needs it.
- **No root lint/format config change.** Checked: there is no root-level `.eslintrc*`, `.prettierrc*`, `eslint.config.*`, or similar - only `apps/mobile/eslint.config.js`, which is scoped to `apps/mobile` already (the `mobile` job's `working-directory` plus the fact that `.worktrees/` lives above `apps/mobile` means it's never in scope anyway). The root `.gitignore` already has `.worktrees/` (added by an earlier task, see `.agents/changes/2026-12-04-docs-worktree-rules.md`). Nothing needed fixing for this point.
- **Node 22** for the `mobile` job: no `.nvmrc`/`engines` field exists anywhere in the repo to match, so this is a judgment call (an Active LTS line compatible with Expo SDK 58 / RN 0.88 / TS ~6.0.3, none of which were installed in this worktree to verify engine constraints directly - see "Not done" below). If a future task adds an `.nvmrc` or `engines` field, prefer wiring `actions/setup-node`'s `node-version-file` input to it instead of a hardcoded version here.
- **`persist-credentials: false`** on both checkouts: nothing in this workflow pushes or otherwise needs the checkout's git credentials, so turning that off is a small extra hardening consistent with the least-privilege ask, beyond just the `permissions:` block.
- **Trigger is `pull_request`/`push` to `main` only** (not every branch): matches "PRs are the important one" from the task and keeps runs to the cases that matter (every PR against `main`, plus the rare direct push to `main`).

## Contracts other agents depend on
- Workflow file: `.github/workflows/ci.yml`. Job names `mobile` and `database` - if branch protection / required status checks get configured later (not done in this task), those are the check names to require.
- No new npm scripts were added to any `package.json`; CI calls existing scripts (`lint`, `typecheck`, `test` in `apps/mobile/package.json`) and existing root `supabase`/`npm audit` CLI commands directly. Anyone renaming `apps/mobile/package.json`'s `lint`/`typecheck`/`test` scripts must update `ci.yml` too.
- CI needs zero repository secrets. If a future task adds one (e.g. for a deploy job), that's a different trust level than this file and should get its own security review focus on secret scope.

## Not done / known gaps / unverified
- **Could not run this workflow end-to-end.** There's no GitHub Actions runner or `act` (checked: not installed in this environment) available here, so nothing in `ci.yml` was executed for real - this is careful manual reasoning (reading each action's own README/inputs via its actual tagged source, matching every command to the repo's existing `package.json` scripts and `docs/local-dev.md`), not a test run. In particular, unverified:
  - Whether `supabase start` succeeds within the 20-minute job timeout on a fresh GitHub-hosted runner (local docs note first-run image pulls can take 10+ minutes on a home connection; CI runners are typically faster but this wasn't measured).
  - Whether `supabase db lint` behaves identically when run against a runner that just did `supabase start` + `db reset` in the same job vs. the local flow (same commands, never literally run back-to-back in CI).
  - Whether Node 22 is in fact compatible with every dependency in `apps/mobile` - `node_modules` wasn't installed in this worktree (would have meant running `npm ci` at the root of a worktree, which isn't part of this task), so `npm run lint`/`typecheck`/`test` were read, not executed, here either. The mobile job's own first PR run on GitHub is the first real execution.
  - The `npm audit --omit=dev --audit-level=high` step is expected to fail right now (pre-existing advisories, issue #16) - that's confirmed by the issue text, not by running the command, since `node_modules` isn't installed locally in this worktree.
- Didn't touch `apps/mobile/package.json` at all, per the task's instruction to avoid it and prefer calling existing commands directly - no new script was needed for anything CI does.
- Branch protection / required status checks on `main` were not configured (out of scope: that's a repo-settings change, not a file in this diff, and nobody asked for it explicitly) - the orchestrator may want to turn these two job names into required checks once they've gone green at least once.

## Notes for other agents
- If `#16` (npm audit fixes) lands first and this PR hasn't merged yet, rebase and the audit step should go green; no workflow change needed either way.
- If someone adds a root-level `package.json` with real cross-package tooling later (the task that introduced this file was explicitly told not to invent one), revisit whether `ci.yml` should gain a root-level job/step instead of only per-folder (`apps/mobile`, `supabase/`) ones.
- `docs/local-dev.md`'s "Loopback-only network" / "Local MCP" sections are the sources this entry's network reasoning is based on; re-read them if that reasoning is ever challenged, rather than trusting this summary alone.
