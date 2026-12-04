# Local development (Supabase)

Requires Docker Desktop and Node. The CLI is a devDependency (`npx supabase`).

## Commands (repo root)
| Script | Does |
|---|---|
| `npm run db:start` | `supabase start` (first run pulls many images, can take 10+ min) |
| `npm run db:stop` | `supabase stop` |
| `npm run db:reset` | recreate DB, apply migrations + `supabase/seed.sql` |
| `npm run db:test` | run pgTAP tests in `supabase/tests` |
| `npm run db:types` | regenerate `packages/shared/db-types.ts` |

New migration: `npx supabase migration new <name>`. Lint: `npx supabase db lint`.

## Ports (config.toml defaults)
API 54321, DB 54322, Studio 54323, Mailpit (inbucket) 54324. Project id `wg-swiper`.

## One stack per machine
Ports are fixed, so only one local stack can run. Parallel worktrees share it; do not run `db reset` while another task uses it. The stack is started and stopped only from the main checkout (repo root on `main`), never from a worktree; DB tasks in worktrees only run `db reset --network-id local-network` and `test db` against it.

## Keys
Run `npx supabase status` for the URL and anon/service keys. They are well-known local demo keys but are not committed. Put them in an untracked `.env` as `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The service-role key never goes into the app.

## Loopback-only network (recommended default)
```
docker network create -o 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1' local-network
npx supabase start --network-id local-network
```

## Auth config
Email signup on, confirmations off locally (mail goes to Mailpit anyway), password min 8, JWT expiry 3600 (default). Apple/social providers disabled until configured with env secrets.

`config.toml` is tuned for local dev and is **not** applied to the cloud project unless someone runs `supabase config push`. Never push it unchanged.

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
Verified 2026-12-04 (CLI v3.0.0): `http://localhost:54321/mcp` answers MCP JSON-RPC **without any auth**, and the API port is bound to **all interfaces** (`0.0.0.0:54321`) by default. Tools include `execute_sql`, `apply_migration`, `get_advisors`, `generate_typescript_types`, `get_publishable_keys`.
- Anyone on the same network can read and change your local DB through it. Use the loopback-only network above on any network you don't fully trust (cafés, coworking, client Wi-Fi).
- Keep manual tool approval on in your MCP client.
- Useful for the security gate: `get_advisors` with `{"type":"security"}` runs the Supabase security advisor against the local DB.
