# Progress

Current state of the project and what comes next. Read this first in every session; update it as described in `CLAUDE.md` ("Progress file").
Public repo: no secrets, keys, personal data or customer details here.

**Last updated:** 2026-12-04

## Where we are
- **Phase:** 0 (Foundation) mostly done; Phase 1 pair **P1** in progress.
- **Milestone:** M0 (foundation merged, local Supabase running) reached except CI.

## Done (on `main`)
| PR | What |
|---|---|
| #1 | Security review gate, `.agents/` team knowledge |
| #2 | Local Supabase + MCP setup in the plan |
| #3 | Supabase local setup, `profiles` + RLS, `complete_onboarding` RPC, `private` schema convention, 26 pgTAP tests |
| #4 | Expo app scaffold: tab shell, DE/EN i18n, theme, 6 tests |
| #5 | Worktrees in gitignored `.worktrees/`, cleanup rule, review follow-ups |

## In progress
| Task | Issue | Branch / worktree | Status |
|---|---|---|---|
| P1 DB: profiles, prefs, listings, tags schema + RLS + pgTAP (includes #6) | #10, #6 | `feat/db-profiles` in `.worktrees/feat-db-profiles` | Migrations and tests written, not committed yet; agent resumed after a session stop |
| P1 UI: design system + swipe card with mock data | #11 | `feat/ui-kit-swipe-card` in `.worktrees/feat-ui-kit-swipe-card` | Components and tests written, not committed yet; agent resumed after a session stop |
| `PROGRESS.md` rule | PR #12 | `docs/progress-file` in `.worktrees/docs-progress-file` | This PR |

## Next steps
1. Finish P1: both PRs pushed, independent security review SAFE, merge one at a time, run checks on `main`, delete worktrees, add `INDEX.md` lines.
2. P2 pair: mobile auth (email + Apple + Google, session guard) and DB swipes/matches/discovery RPC/blocks/reports.
3. Open follow-ups (can be picked up between pairs):
   - #7 local stack on loopback by default (`db:start` **and** `db:reset` need `--network-id local-network`), worktree cleanup check
   - #8 least-privilege `.mcp.json` (WP 0.4)
   - #9 CI for mobile and DB checks (rest of WP 0.1)

## Blockers / watch out
- Local Supabase stack: start/stop only from the main checkout (rule added in PR #12). It is currently running, started from `.worktrees/feat-db-profiles` before the rule; restart it from main once P1 DB is done.
- `npx supabase db reset` without `--network-id local-network` splits the local stack (auth/realtime crash, MCP advisors fail). See #7.
- If `supabase start` fails with "all predefined address pools have been fully subnetted", Docker has too many networks; ask before pruning (other projects use them).
- The local untracked `.mcp.json` is not least-privilege; don't commit it or point it at prod (#8).
