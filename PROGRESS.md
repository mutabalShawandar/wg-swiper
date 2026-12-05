# Progress

Current state of the project and what comes next. Read this first in every session; update it as described in `CLAUDE.md` ("Progress file").
Public repo: no secrets, keys, personal data or customer details here.

**Last updated:** 2026-12-05

## Where we are
- **Phase:** 0 (Foundation) done except CI (#9); Phase 1 pairs **P1, P2 and P3 done**. Next: a minimal chat/messaging feature to complete the swipe→match→chat MVP, or the smaller follow-ups below.
- **Milestone:** M1 (sign in, profile, photos) **done**: sign-in (P2), onboarding/profile edit/photo upload (P3) all on `main`. M2 (chat) not started.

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
| #27 | P3 DB: `profile-photos`/`listing-photos` private storage buckets, RLS on `storage.objects` (own-folder write; read = owner or any authenticated user not blocked with them), security-definer cleanup triggers (`search_path=''`), 376/376 pgTAP, seeded local-only seeker/host test accounts with photos (closes #26). SAFE with one accepted risk tracked as #28 (cleanup removes the DB-side storage row but doesn't guarantee the backend blob is deleted — not exploitable today, no account-deletion feature exists yet). |
| #29 | P3 mobile: 4-step onboarding wizard (role/basics/prefs/tags/photos), profile edit screen, `PhotoManager`; no upload/delete RPC — client calls the Storage SDK directly under the PR #27 RLS contract; DE/EN strings; screenshots in `docs/screenshots/pr-29-onboarding-profile/` (closes #25). Known gap: HEIC photos aren't converted/rejected client-side (surfaces a generic upload error; server-side MIME allowlist still enforces it). |

Checks on `main` after P3: DB 376/376 pgTAP, `db lint` clean (public, private); mobile lint, typecheck and Jest (74/74) pass. Dev-only seeker/host test accounts applied to the local stack (not auto-seeded by `db reset` — see "Blockers" below for how to reapply).

## In progress
| Task | Issue | Branch / worktree | Status |
|---|---|---|---|
| Progress + index update after P3 | – | `docs/progress-p3` in `.worktrees/docs-progress-p3` | This PR |
| Loopback `--network-id` flags, docs, IPv6 investigation | #7 | `docs/loopback-networking` in `.worktrees/docs-loopback-networking` | In progress |

## Next steps
1. Decide next feature direction: a minimal chat/messaging feature (DB schema + RLS + a basic screen) is the remaining piece for a true swipe→match→chat MVP; not started.
2. Tracked risk follow-up: **#28** — storage cleanup triggers don't guarantee the backend blob is deleted, only the DB-side row. Must be addressed before/alongside any account-deletion feature (product guardrail requires account deletion to always work).
3. Small follow-ups that fit between bigger tasks:
   - #23 new-password screen + email-confirmation links (needed before prod confirmations), strict callback
   - #16 critical/high `npm audit` advisories in `apps/mobile` (`cross-spawn`, `ws`)
   - #8 least-privilege `.mcp.json` (WP 0.4)
   - #9 CI for mobile and DB checks (rest of WP 0.1)
   - #22 store 18+/terms/privacy consent server-side (currently only enforced client-side at sign-up)
4. Later requirements already tracked: #15 (discovery location privacy, listing cap, privacy policy and store labels — photo storage/cleanup part of #15 is now done via #27/#28).

## Blockers / watch out
- Local Supabase stack runs from the main checkout on `local-network`. Worktrees only run `db reset` / `test db` / `db lint` with `--network-id local-network`, never `start`/`stop`.
- `supabase_vector_wg-swiper` (log collector) restart-loops; doesn't affect dev, tests or advisors.
- If `supabase start` fails with "all predefined address pools have been fully subnetted", Docker has too many networks; ask before pruning (other projects use them).
- On Windows, removing a worktree can fail with "Filename too long" (`node_modules`); use the `fs.rmSync` fallback in `CLAUDE.md`, only under `.worktrees/`. If that fallback also fails with `EPERM`, something inside the worktree still has an open file handle — check for a lingering dev server (e.g. `npx expo start --web`) a task left running and stop it first (`netstat -ano` for the port, then stop that PID), then retry.
- No Android/iOS simulator is installed on this machine; UI screenshots and manual verification use Expo web only. Gesture physics, native file-picker flows (photo pick/upload), and dark-mode contrast remain unverified on a real device/simulator.
- Dev-only seeker/host test accounts (seeded via PR #27) are **not** auto-applied by `supabase db reset` (they broke pgTAP tests that count rows globally). After any reset, reapply by hand: `docker exec -i supabase_db_wg-swiper psql -U postgres -d postgres < supabase/seed/dev-accounts.sql` then `bash supabase/seed/upload-dev-photos.sh`. Credentials are in that SQL file (public repo: fixed, clearly-fake, `.local`-domain, dev-only — never reused for anything real).
- The local untracked `.mcp.json` is not least-privilege; don't commit it or point it at prod (#8).
