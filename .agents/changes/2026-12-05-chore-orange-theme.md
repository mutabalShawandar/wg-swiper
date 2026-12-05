---
title: Orange theme (WG-Gesucht inspired) and forced light mode
type: change
branch: chore/orange-theme
pr: <filled in PR description>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `apps/mobile/src/ui/theme.ts`: light-mode `primary`/`onPrimary` changed from rose/red
  (`#E11D48`/white) to orange/dark (`#F0871F`/`#111827`, contrast ~6.9:1). Colors inspired by
  wg-gesucht.de's own live palette (sampled via browser inspection, not guessed): their primary
  orange is `#F0871F`; their own CTA buttons use a dark slate `#37474F`, already almost identical
  to this app's existing `pass` color (`#374151`), so that one was left as-is.
- `useTheme()` now always returns the `light` palette; `useColorScheme()` is no longer consulted.
  The `dark` palette object is kept (shared type/shape) but is unreachable by design — a product
  decision, not a bug.
- `apps/mobile/app.json`: `userInterfaceStyle` changed `automatic` → `light`, so native chrome
  (status bar, system dialogs) also never switches to dark.

## How to use it
Nothing to import differently — `useTheme()`'s `colors.primary`/`onPrimary` already flow through
every component that used them (`Button`, `Chip`, `Checkbox`, `TextField`, tab bar, loading
spinners). No component changes were needed.

## Decisions and why
- Used dark text (`onPrimary: #111827`) on the vivid orange rather than white, to hit WCAG
  AA (4.5:1) — `#F0871F` only reaches ~2.6:1 with white text. This mirrors how WG-Gesucht's own
  site also avoids using pure orange-with-white-text for body-sized UI.
- Forcing light mode is a deliberate product choice (per the project owner), not a contrast
  workaround — the dark palette was already accessible before this change.

## Contracts other agents depend on
None new. `useTheme()`'s return shape is unchanged (`scheme` is now always `'light'`).

## Not done / known gaps / unverified
- Not visually verified on a real device/simulator (none installed on this machine) — checked via
  Expo web only (screenshots in `docs/screenshots/pr-orange-theme/`).
- Did not re-derive every existing contrast pair; only `onPrimary/primary` changed, so only that
  ratio was recomputed (comment in `theme.ts` updated accordingly).

## Notes for other agents
If a future task wants a real dark mode back, `palette.dark` is already there and already
accessible — just change `useTheme()`'s `scheme` line back to reading `useColorScheme()`.
