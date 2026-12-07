# WG Swiper

[![CI](https://github.com/mutabalShawandar/wg-swiper/actions/workflows/ci.yml/badge.svg)](https://github.com/mutabalShawandar/wg-swiper/actions/workflows/ci.yml)

**"Search who you'd like to live with, not just an apartment."**

Tinder-style matching for shared flats (WG) in Germany. People looking for a room and people with a room to offer swipe on each other; a mutual like opens a chat, so there's no endless texting before a viewing.

iOS + Android, German (default) + English.

## Screenshots

| Discover | Matches | Chat | Consent |
|---|---|---|---|
| ![Discover](docs/screenshots/pr-orange-theme/02-discover.jpg) | ![Matches](docs/screenshots/feat-chat-mobile/matches-list.jpg) | ![Chat](docs/screenshots/feat-chat-mobile/thread.jpg) | ![Consent](docs/screenshots/issue-22-consent/03-consent-screen-blocking.jpg) |

## How it works

1. **Onboard** — sign up, pick a role (seeker or host), build a profile: photos, bio, lifestyle tags, budget, city, move-in date.
2. **Discover** — swipe through profiles of the opposite role.
3. **Like / Pass.**
4. **Mutual like → Match → chat**, in-app.
5. **Unmatch, block, or report** at any time.

## Tech stack

| Layer | Choice |
|---|---|
| Mobile | Expo (React Native) + TypeScript, Expo Router |
| Swipe UI | `react-native-gesture-handler` + `reanimated` |
| State / data | TanStack Query + Zustand |
| i18n | `i18next` + `expo-localization` (DE/EN) |
| Backend | Supabase (Postgres, Auth, Storage) — local via Docker for dev, Supabase Cloud (EU) for prod |
| CI | GitHub Actions — mobile (lint/typecheck/test/audit) + database (reset/pgTAP/lint) |

## Project structure

```
apps/mobile/          Expo app (feature-folder structure under src/features/<feature>/)
supabase/
  migrations/          SQL migrations (schema, RLS, RPCs)
  tests/               pgTAP tests
  seed/                local-only dev seed data
docs/                  product plan, API contracts, local dev setup
```

## Getting started (local dev)

Prerequisites: Node.js, Docker (for the local Supabase stack), the Supabase CLI (via `npx`).

```bash
# 1. Start the local Supabase stack (Docker must be running)
npm run db:start

# 2. Apply migrations + seed data
npm run db:reset

# 3. Configure the mobile app
cp apps/mobile/.env.example apps/mobile/.env
# fill in EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY from:
npx supabase status

# 4. Run the app
cd apps/mobile && npm install && npm run dev
```

See `docs/local-dev.md` for the full local setup (auth providers, loopback-only networking on Windows, production checklist) and `docs/PLAN.md` for the full product plan.

## Testing

```bash
# Mobile
cd apps/mobile && npm run lint && npm run typecheck && npx jest --ci

# Database
npm run db:test
npm run db:lint
```

## Status

Core MVP loop (sign-in → discover → match → chat) works end to end against real data. See `docs/PLAN.md` and `docs/api.md` for current scope and RPC contracts.
