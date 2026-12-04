---
title: Supabase local setup, base profiles migration, RLS test
type: feature
branch: feat/supabase-local-setup
pr: https://github.com/mutabalShawandar/wg-swiper/pull/3
status: done
date: 2026-11-04
---
## What was built (and where: file paths)
- `supabase/config.toml` (project_id `wg-swiper`, password min 8, email signup on, confirmations off locally)
- `supabase/migrations/20261104093724_base_profiles.sql`: postgis (schema `extensions`), enum `user_role`, table `profiles`, RLS + policies, `set_updated_at` trigger, security definer `handle_new_user` + trigger on `auth.users`, security definer RPC `complete_onboarding(p_role)`
- `supabase/seed.sql` (dev-only, effectively empty), `supabase/tests/profiles_rls.test.sql` (pgTAP, 24 assertions)
- Root `package.json` scripts `db:start|stop|reset|types|test`, `supabase` devDependency
- `docs/local-dev.md`, `docs/api.md`

## How to use it (commands, ports, how to start/reset/test/gen types, examples)
`npm install`, then `npm run db:start`, `db:reset`, `db:test`, `db:types`, `db:stop`. Ports: API 54321, DB 54322, Studio 54323, Mailpit 54324. Details in `docs/local-dev.md`.

## Decisions and why (config choices, alternatives rejected)
- birthdate/display_name nullable: the row is created at signup, collected in onboarding. 18+ enforced by CHECK.
- No delete grant to clients; account deletion via auth cascade / future security definer RPC.
- No insert grant: the signup trigger is the only way a row is created.
- Column-level update grant (`display_name`, `birthdate`, `bio`, `locale`). `role` and `onboarding_done` change only through `complete_onboarding`, which locks the role, so later policies can trust them.
- CHECK `profiles_onboarding_complete`: `onboarding_done` implies `birthdate` (18+) and `display_name` are set. Discovery/matching may rely on `onboarding_done`.
- `config.toml` is local-only; prod auth settings are a checklist in `docs/local-dev.md`.
- `auth.uid()` wrapped in `(select ...)` for planner caching.
- Confirmations off locally (Mailpit exists anyway); turn on for prod.

## Contracts other agents depend on (tables, enums, RPCs, RLS rules, type file location, migration naming)
See `docs/api.md`. Migrations named `YYYYMMDDHHMMSS_name.sql` via `supabase migration new`. Type file: `packages/shared/db-types.ts` (regenerate with `npm run db:types` after every migration). Privileged functions live in schema `private`; `public` holds only security invoker wrappers.

## Not done / known gaps / unverified (be honest, include the verified local MCP findings)
- Verified 2026-12-04 on Docker Desktop with CLI v3.0.0: `supabase start`, `db reset`, `test db` (26/26 pass), `db lint` on `public`/`private` (clean), security + performance advisors via local MCP `get_advisors` (no findings). `packages/shared/db-types.ts` generated.
- Local MCP: no auth, API bound to `0.0.0.0:54321` by default (see `docs/local-dev.md`). Loopback network option documented, not tested.
- Changing role after onboarding is not supported (role locks in `complete_onboarding`).
- Prod auth settings are a checklist in `docs/local-dev.md`, not applied anywhere.
- If `supabase start` fails with "all predefined address pools have been fully subnetted", Docker has too many networks: `docker network prune` removes unused ones.

## Notes for other agents (what to reuse, what NOT to rebuild, pitfalls, one-stack-per-machine rules)
- One local stack per machine (fixed ports); do not reset while others use it.
- Do not commit keys from `supabase status`.
