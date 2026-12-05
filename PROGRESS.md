# Progress

Current state of the project and what comes next. Read this first in every session; update it as described in `CLAUDE.md` ("Progress file").
Public repo: no secrets, keys, personal data or customer details here.

**Last updated:** 2026-12-05

## Where we are
- **Phase:** 0 (Foundation) done, including CI (#9). Phase 1 pairs **P1, P2 and P3 done**.
- **Milestone:** M1 (sign in, profile, photos) **done**. **M2 (chat) done.** The full **swipe → match → chat MVP is real and working end to end** — not mock data, not only pre-seeded fixtures: verified live by swiping for real between the two seeded test accounts and getting a genuine server-created match, then chatting on it.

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
| #31 | Progress + index update after P3 |
| #32 | Loopback-by-default local Supabase (`--network-id local-network` everywhere, `scripts/db-start.js`); documented, not-fixable-at-config-level Windows/Docker Desktop gap (host-forwarder ignores `host_binding_ipv4`, ports still reachable on `0.0.0.0`/`::`) with a firewall mitigation (closes #7) |
| #36 | Chat DB: `messages` table, RLS keyed off `matches.unmatched_at` (a match keeps seeing history after unmatch/block but can't send new messages), 1–2000 char body check, pgTAP coverage (closes #34) |
| #38 | Mobile chat: matches tab wired to real data, thread screen, polling via TanStack Query (no realtime this round), "this match has ended" error for the one real RLS behavior difference, DE/EN strings (closes #35). Rebased/reconciled against #36's real schema after both merged. |
| #39 | Orange theme, inspired by wg-gesucht.de's own live palette (sampled via browser inspection); dark text on the orange (not white) for WCAG AA (~6.9:1); app forced to always-light regardless of system theme (closes #37) |
| #41 | Fixed non-RFC4122 placeholder UUIDs in dev seed accounts (from #27) that were breaking the mobile app's strict `zod` `.uuid()` validation right after sign-in ("profile could not be loaded", photo upload failing) (closes #40) |
| #44 | Seeded a real mutual match between the two dev test accounts directly in seed SQL, as a safety net so Matches/Chat were testable even before #45 landed (closes #43) |
| #45 | **The core fix**: Discover screen was still 100% mock data end-to-end (like/pass were no-op stubs) — wired to the real `get_discovery_feed()`/`swipe()` RPCs, cursor pagination, a "New match!" banner, i18n'd RPC error handling, defensive view-model types so email/birthdate/exact location can't be rendered even though the raw RPC row carries more. Verified live: real swipe between the two test accounts created a genuine new match (closes #42) |
| #46 | `scripts/db-start.js`: `spawnSync`'s `status: null` (process never spawned, e.g. `npx` missing) now exits 1 instead of silently reporting success (closes #33) |
| #47 | First CI in the repo: GitHub Actions, mobile job (lint/typecheck/test/`npm audit --omit=dev --audit-level=high`) + database job (Supabase start/db reset/pgTAP/db lint), least-privilege permissions, every action pinned to a verified commit SHA, zero secrets needed; deliberately omits the loopback-network flag in CI (reasoned: doesn't apply to a single-tenant ephemeral runner) (closes #9) |
| #48 | Mobile `npm audit`: critical (`cross-spawn`) and high (`ws`) fixed via `expo install --fix` + scoped `overrides` (each verified within every real consumer's semver range); 20 remaining moderate `glob`/`minimatch` findings accepted as residual risk — reachable only via `@expo/fingerprint` (an EAS build-tool helper never invoked here) and Jest internals, never the shipped app, no compatible upstream fix yet (closes #16) |

Checks on `main` right now: DB 414/414 pgTAP, `db lint` clean (public, private); mobile lint, typecheck and Jest (86/86) pass; `npm audit --omit=dev` is 0 critical/high (20 moderate, accepted risk, see #48); CI (GitHub Actions) green on both jobs for the first time. Dev-only seeker/host test accounts (with the UUID fix from #41) applied to the local stack.

## In progress
| Task | Issue | Branch / worktree | Status |
|---|---|---|---|
| This progress + index update | – | `docs/progress-overnight` in `.worktrees/docs-progress-overnight` | This PR |

Nothing else is mid-flight — every task opened tonight is merged or closed.

## Next steps
1. **#28** — storage cleanup triggers don't guarantee the backend blob is deleted, only the DB-side row (accepted risk from #27). Must be addressed before/alongside any account-deletion feature (product guardrail requires account deletion to always work).
2. **#22** — store 18+/terms/privacy consent server-side (currently only enforced client-side at sign-up). Worth prioritizing: this is a GDPR/App-Store compliance gap, not just a nice-to-have.
3. **#23** — new-password screen + email-confirmation link handling (needed before prod confirmations), strict callback handling.
4. **#8** — least-privilege `.mcp.json` (the local untracked one isn't yet scoped down).
5. **#15** — broader privacy/abuse epic: discovery location privacy, listing cap, privacy policy and store labels. (Photo storage/cleanup part is done via #27/#28.)
6. No chat realtime yet (polling only, by design for this round) — worth revisiting once there's real usage to justify it.
7. No Android/iOS simulator on this machine — everything tonight was verified via Expo web + live manual testing against the real local stack. Native gesture physics, file-picker flows, and on-device dark-mode behavior (moot now that the app forces light mode, but native chrome like the keyboard/status bar is still unverified on a real device) remain unverified on a simulator/device.

## Blockers / watch out
- Local Supabase stack runs from the main checkout on `local-network`. Worktrees only run `db reset` / `test db` / `db lint` with `--network-id local-network`, never `start`/`stop`.
- `supabase_vector_wg-swiper` (log collector) restart-loops; doesn't affect dev, tests or advisors.
- If `supabase start` fails with "all predefined address pools have been fully subnetted", Docker has too many networks; ask before pruning (other projects use them).
- On Windows, removing a worktree can fail with "Filename too long" (`node_modules`); use the `fs.rmSync` fallback in `CLAUDE.md`, only under `.worktrees/`. If that fallback also fails with `EPERM`, something inside the worktree still has an open file handle — check for a lingering dev server (e.g. `npx expo start --web`) a task left running and stop it first (`netstat -ano` for the port, then stop that PID), then retry.
- No Android/iOS simulator is installed on this machine; UI screenshots and manual verification use Expo web only.
- Dev-only seeker/host test accounts (seeded via PR #27, ids fixed in #41, a real match added in #44) are **not** auto-applied by `supabase db reset` (they broke pgTAP tests that count rows globally). After any reset, reapply by hand: `docker exec -i supabase_db_wg-swiper psql -U postgres -d postgres < supabase/seed/dev-accounts.sql` then `bash supabase/seed/upload-dev-photos.sh`. Credentials are in that SQL file (public repo: fixed, clearly-fake, `.local`-domain, dev-only — never reused for anything real).
- The local untracked `.mcp.json` is not least-privilege; don't commit it or point it at prod (#8).
- The app was briefly phone-tested over WiFi tonight (local Supabase temporarily reachable on the LAN, not just loopback) — check `apps/mobile/.env` isn't still pointed at a LAN IP if you want pure-local/loopback-only testing again, and consider whether the stack should be stopped if it's not actively being used.
