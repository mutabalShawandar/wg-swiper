# Progress

Current state of the project and what comes next. Read this first in every session; update it as described in `CLAUDE.md` ("Progress file").
Public repo: no secrets, keys, personal data or customer details here.

**Last updated:** 2026-12-04

## Where we are
- **Phase:** 0 (Foundation) done except CI (#9); Phase 1 pair **P1 done**; pair **P2 in progress**.
- **Milestone:** M0 reached except CI. M1 (sign in, profile, photos) is next, via P2 and P3.

## Done (on `main`)
| PR | What |
|---|---|
| #1 | Security review gate, `.agents/` team knowledge |
| #2 | Local Supabase + MCP setup in the plan |
| #3 | Supabase local setup, `profiles` + RLS, `complete_onboarding` RPC, `private` schema convention |
| #4 | Expo app scaffold: tab shell, DE/EN i18n, theme |
| #5 | Worktrees in gitignored `.worktrees/`, cleanup rule, review follow-ups |
| #12 | `PROGRESS.md`, push WIP early with explicit staging, containers only from the main checkout |
| #14 | P1 DB: `lifestyle_tags`, `profile_tags`, `profile_photos`, `seeker_prefs`, `listings`, `listing_photos`, `wg_type`, photo reorder RPCs, birthdate lock (#6); 161 pgTAP tests (closes #10, #6) |
| #20 | P2 DB: `swipes`, `matches`, `blocks`, `reports`; RPCs `swipe`, `unmatch`, `block`, `unblock`, `report_user`, `get_discovery_feed`, `get_matches`; one card per person; blocks can't be detected through swipe responses; ~2 km location grid, distances "< 3 km" minimum; 342 pgTAP tests; 3 security reviews (closes #19) |
| #13 | P1 UI: design system (`src/ui`), Discover swipe deck with like/pass buttons and mock data, reanimated 4.7.1 (closes #11) |

Checks on `main` after P1: DB 161/161 pgTAP, `db lint` clean; mobile lint, typecheck and Jest (21/21) pass.

## In progress
| Task | Issue | Branch / worktree | Status |
|---|---|---|---|
| P2 mobile auth: email + Apple + Google, session guard, gesture root view | #18 | `feat/mobile-auth` in `.worktrees/feat-mobile-auth` | Agent started 2026-12-04 |
| Progress update for P2 | – | `docs/progress-p2` in `.worktrees/docs-progress-p2` | Open until P2 merges |

## Next steps
1. Finish **P2** (#18, #19): security review, merge one at a time, checks on `main`, cleanup. Then **P3**: onboarding + profile edit + photo upload, and storage buckets/policies + seed data (follows #15).
2. Small follow-ups that fit between pairs:
   - #7 loopback by default: `db:start`, `db:reset`, `db:test` and `db lint` all need `--network-id local-network`; docs wording; IPv6 `::` listening on Windows
   - #16 critical/high `npm audit` advisories in `apps/mobile` (`cross-spawn`, `ws`)
   - #8 least-privilege `.mcp.json` (WP 0.4)
   - #9 CI for mobile and DB checks (rest of WP 0.1)
3. Later requirements already tracked: #15 (discovery location privacy, storage path layout and cleanup, listing cap, privacy policy and store labels).

## Blockers / watch out
- Local Supabase stack runs from the main checkout on `local-network` (restarted after P1). Worktrees only run `db reset` / `test db` / `db lint` with `--network-id local-network`, never `start`/`stop`.
- `supabase_vector_wg-swiper` (log collector) restart-loops; doesn't affect dev, tests or advisors.
- If `supabase start` fails with "all predefined address pools have been fully subnetted", Docker has too many networks; ask before pruning (other projects use them).
- On Windows, removing a worktree can fail with "Filename too long" (`node_modules`); use the `fs.rmSync` fallback in `CLAUDE.md`, only under `.worktrees/`.
- The local untracked `.mcp.json` is not least-privilege; don't commit it or point it at prod (#8).
- The app has not been run on a device or simulator yet; gesture physics and dark-mode contrast are unverified.
