---
title: Project README with screenshots
type: change
branch: docs/readme
pr: https://github.com/mutabalShawandar/wg-swiper/pull/57
status: done
date: 2026-12-07
security: SAFE @ 1011068
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `README.md` (repo root, new file): pitch, a 4-image screenshot gallery, core loop summary, tech
  stack table, project structure, local dev getting-started steps, testing commands, status.
- No code changes.

## How to use it
Nothing to import — it's the GitHub landing page. Screenshots are referenced in place from the
existing `docs/screenshots/*` directories (not duplicated/moved).

## Decisions and why
- Screenshots reused from existing PRs rather than captured fresh (repo owner's choice: faster,
  no need to start the local stack). Picked only **post-orange-theme** screenshots (Discover,
  Matches, Chat, Consent) so the gallery matches the app's current look; skipped the onboarding/
  profile-edit screenshots from PR #29 (pre-orange-theme, inconsistent) and the sign-in screenshot
  from `pr-orange-theme/01-sign-in.jpg` (shows a "Continue with Apple" button that no longer
  exists after #55 — would be misleading to show it as current).
- No License section: no `LICENSE` file exists in the repo yet, so the README doesn't claim one.
- Commands given (`npm run db:start`, `npm run db:reset`, `cd apps/mobile && npm run dev`, etc.)
  were checked against the actual `package.json` scripts at both root and `apps/mobile`, not
  assumed from `CLAUDE.md`'s own (admittedly marked-placeholder) "Useful commands" list.

## Contracts other agents depend on
None. Pure documentation.

## Not done / known gaps / unverified
- No fresh screenshots captured; the four used are the best currently-available, theme-consistent
  ones, not a purpose-shot set for this README.
- Not rendered in GitHub's actual preview (no network fetch available here) — reviewed as raw
  markdown + confirmed every referenced path exists in the repo.

## Notes for other agents
- If a future task recaptures screenshots (e.g. after a UI change), update the four image paths
  here too so the README doesn't go stale relative to the app.
