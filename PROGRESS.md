# Progress

Current state of the project and what comes next. Read this first in every session; update it as described in `CLAUDE.md` ("Progress file").
Public repo: no secrets, keys, personal data or customer details here.

**Last updated:** 2026-12-04

## Where we are
- **Phase:** 0 (Foundation) done except CI (#9); Phase 1 pairs **P1 and P2 done**. Next: pair **P3**.
- **Milestone:** M0 reached except CI. M1 (sign in, profile, photos): sign-in done (P2), profile and photos next (P3).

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
| #21 | P2 auth: email sign-in/up/out + reset request, Apple (native iOS) and Google via PKCE, sign-in tokens in chunked SecureStore (this device only, no backup), `Stack.Protected` guard (signed out → sign-in, not onboarded → onboarding placeholder, else tabs), 18+ and consent checkboxes at sign-up, gesture root view; 3 security reviews (closes #18) |
| #13 | P1 UI: design system (`src/ui`), Discover swipe deck with like/pass buttons and mock data, reanimated 4.7.1 (closes #11) |

Checks on `main` after P2: DB 342/342 pgTAP, `db lint` clean, auth settings loaded (email on, Apple/Google off locally); mobile lint, typecheck and Jest (57/57) pass.

## In progress
| Task | Issue | Branch / worktree | Status |
|---|---|---|---|
| Progress + index update after P2 | – | `docs/progress-p2` in `.worktrees/docs-progress-p2` | This PR |

## Next steps
1. **P3 pair**: mobile onboarding + profile edit + photo upload (must require 18+/terms/privacy from every user before `complete_onboarding`, #22) and DB/storage: buckets, storage policies for the `<owner_id>/<file>` layout, photo cleanup on deletion, seed data (#15). Consider storing consent server-side in the same pair (#22).
2. Small follow-ups that fit between pairs:
   - #7 loopback by default: `db:start`, `db:reset`, `db:test` and `db lint` all need `--network-id local-network`; docs wording; IPv6 `::` listening on Windows
   - #23 new-password screen + email-confirmation links (needed before prod confirmations), strict callback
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
