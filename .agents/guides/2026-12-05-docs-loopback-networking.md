---
title: Loopback-by-default local Supabase + Windows IPv6/0.0.0.0 finding
type: guide
branch: docs/loopback-networking
pr: <filled in after opening the PR>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `scripts/db-start.js` (new): cross-platform (Windows/macOS/Linux) wrapper used by `npm run db:start`. Creates the `local-network` docker network (loopback-bound IPv4) if it doesn't exist yet, then runs `supabase start --network-id local-network`. Replaces the old plain `supabase start`.
- `package.json` (root, `db:*` lines only): `db:start` now points at the script above; `db:reset` and `db:test` now pass `--network-id local-network`; added a new `db:lint` script (`supabase db lint --network-id local-network`) so linting goes through the same convention instead of only being documented as a bare `npx` command.
- `docs/local-dev.md`: commands table updated to match the scripts above; added an explicit "always pass `--network-id local-network` to any `supabase` subcommand you run directly" note (it's a global CLI flag, confirmed via `npx supabase --help` on each subcommand); rewrote "Loopback-only network" with the Windows finding below and firewall mitigation; updated "Local MCP" wording to stop implying the network setting alone is sufficient.
- `docs/PLAN.md`: updated the "Local development & MCP" bullet to point at `npm run db:start` and the Windows caveat in `docs/local-dev.md` instead of restating the manual two-line command as if it were a complete fix.

## How to use it
- `npm run db:start` (main checkout only, per `CLAUDE.md`) — idempotent, safe to re-run.
- `npm run db:reset`, `npm run db:test`, `npm run db:lint` — safe from any worktree against the already-running stack, matching `CLAUDE.md`'s "Containers start only from the main checkout" rule.

## Decisions and why
- Implemented the `db:start` fix as a small Node script rather than two separate shell snippets (bash vs PowerShell), per the issue's "works on Windows and macOS/Linux" requirement — one implementation, no platform branching in `package.json` itself.
- Added `db:lint` as a new npm script (previously only documented as a bare `npx supabase db lint`) so every command the issue names goes through the same `--network-id` convention consistently, rather than leaving lint as the one bare-CLI exception.
- Did not edit `CLAUDE.md` (its "Useful commands" still shows plain `supabase start`/`supabase db reset`, and its worktree-cleanup `git log @{u}..` exit-code bug from issue #7 is untouched) — out of scope per this task's explicit instructions. Flagging this for the orchestrator; see "Not done" below.
- Did not touch `supabase/config.toml` or hand-edit the generated compose: investigation (below) showed the Windows gap isn't fixable there.

## Contracts other agents depend on
- `npm run db:start` / `db:stop` / `db:reset` / `db:test` / `db:lint` are the only supported entry points now; anyone running `npx supabase ...` directly must add `--network-id local-network` themselves (documented in `docs/local-dev.md`).
- `scripts/db-start.js` has no params/env contract; it just shells out to `docker` and `npx supabase`, both already required dev tools.

## Not done / known gaps / unverified
- **IPv6 `::` / `0.0.0.0` finding (verified, not fixable here):** On this Windows machine (Docker Desktop 28.3.3, WSL2 backend), `local-network` is correctly configured (`docker network inspect` shows `host_binding_ipv4: 127.0.0.1`, `enable_ipv6: false`), and no container has an explicit per-port `HostIp` (relies on that network default). Despite that, `netstat -an` showed every published port (54321/54322/54323/54324/54327) `LISTENING` on `0.0.0.0` **and** `[::]`/`[::1]` on the Windows host — confirmed with the stack already running from the main checkout, i.e. this is the *current, real* exposure, not a hypothetical. This is a Docker Desktop for Windows host-port-forwarder limitation (it doesn't consult the network's `host_binding_ipv4` option the way Linux's native `docker-proxy` does); there is no fix in `supabase/config.toml` (no port-binding/host option exists there) or in hand-editing the generated compose (not meant to be edited, and wouldn't survive a `supabase start`). Documented in `docs/local-dev.md` with the evidence and a recommended (not applied) Windows Firewall mitigation. **Not independently re-verified on macOS/Linux for this task** — flagged as unverified there.
- `CLAUDE.md` still has the two items from issue #7 that this task was told not to touch: its "Useful commands" block shows plain `supabase start`/`supabase db reset` (now inconsistent with the real commands in `docs/local-dev.md`), and its worktree-cleanup rule still says `git log @{u}..` "prints nothing" without checking exit code or that the upstream actually exists — issue #7's point that this looks identical to "fully pushed" when the upstream is simply gone is still unresolved. No script performs this cleanup check anywhere else in the repo to fix instead. Needs a follow-up task scoped to allow editing `CLAUDE.md`.
- Did not run `npm run db:reset`/`db:test`/`db:lint` end-to-end against the live stack for this change (no schema touched, and the running stack has other worktrees' seed/test data); verified the `--network-id` flag itself via `npx supabase <cmd> --help` (global flag, confirmed on `start`, `db reset`, `test db`, `db lint`) instead.
- `scripts/db-start.js` was syntax-checked (`node --check`) and its network-existence check (`docker network inspect`) was exercised against the real `local-network`, but the "create network" and "start supabase" branches were not executed end-to-end (would have meant running `supabase start`, which this task was told never to do from a worktree).

## Notes for other agents
- Anyone touching `CLAUDE.md`'s "Useful commands" or worktree-cleanup rule next should cross-reference this entry and `docs/local-dev.md`'s "Loopback-only network" section so the two stay consistent.
- If Docker Desktop for Windows ever starts honoring `host_binding_ipv4` for its host-side forwarder (or Supabase CLI adds a per-port host-IP option), re-verify with `netstat -an | findstr 543` and remove the "Known gap on Windows" section in `docs/local-dev.md`.
