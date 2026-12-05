# Local development (Supabase)

Requires Docker Desktop and Node. The CLI is a devDependency (`npx supabase`).

## Commands (repo root)
| Script | Does |
|---|---|
| `npm run db:start` | creates the `local-network` docker network if missing, then `supabase start --network-id local-network` (loopback-only by default, see below; first run pulls many images, can take 10+ min) |
| `npm run db:stop` | `supabase stop` |
| `npm run db:reset` | `supabase db reset --network-id local-network`: recreate DB, apply migrations + `supabase/seed.sql` |
| `npm run db:test` | `supabase test db --network-id local-network`: run pgTAP tests in `supabase/tests` |
| `npm run db:lint` | `supabase db lint --network-id local-network` |
| `npm run db:types` | regenerate `packages/shared/db-types.ts` |

New migration: `npx supabase migration new <name>`.

**Always pass `--network-id local-network` to any `supabase` subcommand you run directly** instead of through these npm scripts (e.g. `npx supabase db diff`, `npx supabase db lint --level warning`). Without it the CLI targets a different, auto-generated network and either fails to find the running stack or spins up a second, non-loopback-restricted one. This applies to every subcommand, not just `start`/`db reset`/`test db`/`db lint` — the flag is a global CLI flag (`npx supabase --help`).

## Ports (config.toml defaults)
API 54321, DB 54322, Studio 54323, Mailpit (inbucket) 54324. Project id `wg-swiper`.

## One stack per machine
Ports are fixed, so only one local stack can run. Parallel worktrees share it; do not run `db reset` while another task uses it. The stack is started and stopped only from the main checkout (repo root on `main`), never from a worktree, via `npm run db:start` / `npm run db:stop`; DB tasks in worktrees only run `npm run db:reset`, `npm run db:test` and `npm run db:lint` against it (all three already pass `--network-id local-network`).

## Keys
Run `npx supabase status` for the URL and anon/service keys. They are well-known local demo keys but are not committed. Put them in an untracked `.env` as `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The service-role key never goes into the app.

## Loopback-only network (default via `npm run db:start`)
`npm run db:start` (`scripts/db-start.js`) now does this automatically on every platform: creates the network if it doesn't exist, then starts the stack on it. Equivalent manual commands:
```
docker network create -o 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1' local-network
npx supabase start --network-id local-network
```

**Known gap on Windows (verified 2026-12-05, Docker Desktop 28.3.3, WSL2 backend):** this network option is correctly applied inside the Docker VM (`docker network inspect local-network` shows `host_binding_ipv4: 127.0.0.1`, `enable_ipv6: false`, and each container's `HostConfig.PortBindings` has no explicit `HostIp`, relying on that default). On Linux, that default is enough to make `docker-proxy` bind only `127.0.0.1`. On Windows, Docker Desktop's separate host-side port forwarder does **not** consult the network's `host_binding_ipv4` option: it still publishes every mapped port on the Windows host's `0.0.0.0` (all IPv4 interfaces) **and** the IPv6 wildcard `::`/`::1`, confirmed with `netstat -an` showing e.g.
```
TCP    0.0.0.0:54321    LISTENING
TCP    [::]:54321       LISTENING
```
for the API port (and the same pattern on 54322/54323/54324/54327) even with `local-network` active. This is a Docker Desktop for Windows host-networking limitation, not a Supabase CLI or `config.toml` setting — there is no port-binding option in `supabase/config.toml`, and the compose file Supabase generates is not meant to be hand-edited. We did not find a clean fix at the Docker/compose config level; don't try to work around it there.

Until Docker Desktop fixes this, treat the local stack as **reachable from the LAN on Windows regardless of this network setting**. Practical mitigations, in order of preference:
- Don't run the local stack on an untrusted network (café/coworking/client Wi-Fi) on Windows; prefer a trusted network or a VPN that isolates you from other devices on the same subnet.
- Add a Windows Defender Firewall inbound **block** rule for TCP `54321-54329` scoped to the `Public` and `Private` profiles (loopback traffic bypasses per-profile filtering, so `localhost` access keeps working): `New-NetFirewallRule -DisplayName "Block Supabase local (non-loopback)" -Direction Inbound -Protocol TCP -LocalPort 54321-54329 -Action Block -Profile Public,Private` (run as Administrator; verify it doesn't also block something else using those ports before applying).
- Re-verify with `netstat -an | findstr 543` (PowerShell) after any Docker Desktop or Supabase CLI upgrade — this is exactly the kind of thing that can silently regress or get fixed upstream.

macOS/Linux users are not known to be affected (Linux's native `docker-proxy`/iptables honor the option directly); this hasn't been independently verified on macOS for this task.

## Auth config
Email signup on, confirmations off locally (mail goes to Mailpit anyway), password min 8, JWT expiry 3600 (default). Apple/social providers disabled until configured with env secrets.

`config.toml` is tuned for local dev and is **not** applied to the cloud project unless someone runs `supabase config push`. Never push it unchanged.

### Auth providers (Apple, Google)
Both are in `supabase/config.toml` (`[auth.external.apple]`, `[auth.external.google]`) with `enabled = false` and only `env(...)` references, so locally the app answers "not set up yet" when you tap them. To try them locally, export these in the shell that runs `supabase start` (main checkout), set `enabled = true` locally (don't commit that) and restart the stack:

| Env var (name only) | What |
|---|---|
| `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID` | Comma-separated: iOS bundle id (native sign-in) and the Apple Services ID (browser flow on Android) |
| `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET` | Apple client secret (JWT signed with the Sign in with Apple key) |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` | Google OAuth web client id |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` | Google OAuth web client secret |

- The app needs no provider env vars: it reads which providers are enabled from the public Auth settings endpoint.
- Redirect: `wgswiper://auth/callback` (in `additional_redirect_urls`). Expo Go uses `exp://<LAN-IP>:8081/--/auth/callback`; add that locally only if you test in Expo Go.
- Native Apple sign-in needs an iOS development build (`usesAppleSignIn` in `app.json`), not Expo Go. Android uses the browser OAuth flow (PKCE) for both Apple and Google.
- Email locally: sign-up needs no confirmation; password-reset mail lands in Mailpit (http://127.0.0.1:54324).
- Session tokens are stored in the keychain/keystore via `expo-secure-store` (chunked, `apps/mobile/src/lib/secureStorage.ts`).

### Production auth checklist (set on the cloud project before launch)
- [ ] Email confirmations **on** (`enable_confirmations`)
- [ ] Secure password change **on** (requires recent login)
- [ ] Stronger password rules (`password_requirements`, min length ≥ 10, leaked-password protection)
- [ ] Real `site_url` and an explicit redirect-URL allow-list (app scheme + store builds only)
- [ ] Custom SMTP for auth mail; rate limits reviewed
- [ ] MFA considered for the admin/dashboard accounts
- [ ] Apple + Google providers configured from secrets, never from committed files
- [ ] API "Exposed schemas" is only `public` (+ `graphql_public`); **never expose `private`** (it holds the security definer functions). The cloud setting is separate from `config.toml`.

## Local MCP
Verified 2026-12-04 (CLI v3.0.0): `http://localhost:54321/mcp` answers MCP JSON-RPC **without any auth**, and the API port is bound to **all interfaces** (`0.0.0.0:54321`) by default (plain `supabase start`, no network-id). Tools include `execute_sql`, `apply_migration`, `get_advisors`, `generate_typescript_types`, `get_publishable_keys`.
- Anyone on the same network can read and change your local DB through it. Use the loopback-only network above (`npm run db:start`) on any network you don't fully trust (cafés, coworking, client Wi-Fi).
- **On Windows this mitigation is incomplete** — see "Loopback-only network" above: even with `local-network` active, the port is still reachable from the LAN via `0.0.0.0`/`::` because of a Docker Desktop host-forwarder limitation, not an MCP setting. The Windows Firewall rule documented there is the real mitigation on Windows; the network alone is not sufficient.
- Keep manual tool approval on in your MCP client.
- Useful for the security gate: `get_advisors` with `{"type":"security"}` runs the Supabase security advisor against the local DB.

## `.mcp.json` (committed, WP 0.4 / issue #8)
The repo root `.mcp.json` is committed and defines two servers, matching the table in `docs/PLAN.md` ("Local development & MCP"):
- `supabase-local` → `http://localhost:54321/mcp`, full dev permissions (no `features`/`read_only` restriction — see "Local MCP" above for why this is safe only because it's local-only and loopback-bound).
- `supabase` (cloud/prod) → scoped with `read_only=true&features=docs,development`. Deliberately **no** `database`, `debugging`, `account`, `functions` or `branching` features against prod.

**Before this works against a real cloud project, the repo owner still needs to:**
1. Replace the placeholder `<YOUR_PROD_PROJECT_REF>` in the `supabase` entry's URL with the real Supabase Cloud project ref (none exists yet). `project_ref` itself is not a secret and is fine to commit once it's real.
2. Authenticate the `supabase` (cloud) entry via OAuth in their own MCP client — an agent cannot and must not do this, and must never put a personal access token in this file.
3. Confirm locally that their MCP client (Claude Code or otherwise) actually loads this `.mcp.json` correctly and that `supabase-local` still connects to the running local stack.

No `supabase-staging` entry yet — add one only once a staging project exists (see `docs/PLAN.md`).
