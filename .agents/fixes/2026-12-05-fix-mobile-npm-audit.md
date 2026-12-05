---
title: Mobile npm audit - fix critical/high advisories, document residual moderate risk
type: fix
branch: fix/mobile-npm-audit
pr: <filled in PR description>
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
`apps/mobile/package.json`, `apps/mobile/package-lock.json`, `apps/mobile/app.json` (closes #16).

Before (on `main`, `npm audit --omit=dev` in `apps/mobile`): 24 vulnerabilities - 1 critical
(`cross-spawn`), 1 high (`ws`), 22 low/moderate (`node-forge`, `terser`, `glob`, `minimatch` and
their dependents). This matches the issue's numbers; nothing shifted from other PRs merged
tonight.

Steps taken, in order:
1. `npx expo install --fix` - bumped 5 direct deps to the SDK-58-recommended patch/minor versions
   (`expo` ~58.0.23 -> ~58.1.1, `expo-linking` ~58.0.17, `expo-router` ~58.0.34, `expo-splash-screen`
   ~58.0.15, `expo-status-bar` ~58.0.5, `jest-expo` ~58.0.16 in devDependencies). This alone pulled
   in a newer `@expo/cli`/`@expo/code-signing-certificates`, which resolved `node-forge` and one of
   the two `ws` copies, and dropped the count to 23 (21 moderate, 1 high, 1 critical).
   Side effect: `expo-splash-screen` and `expo-status-bar` now require being registered as Expo
   config plugins, so `expo install --fix` added them to `app.json`'s `plugins` array. This only
   affects native prebuild config, not any rendered screen - no UI change, no screenshot needed.
2. Added targeted `overrides` in `package.json` for the three remaining safely-bumpable packages,
   each still inside every consumer's declared semver range (confirmed via `npm ls <pkg> --all`
   before adding the override):
   - `"cross-spawn": "7.1.2"` (blanket - every consumer declares `^7.x`; fixes the critical
     GHSA-ghv9-86vm-4v8m/m6qr-m48x-3xhh/w3gc-668g-rf8f, vulnerable range was 7.0.0-7.1.0).
   - `"terser": "5.51.4"` (blanket - only consumer is `metro-minify-terser` via `^5.15.0`; fixes
     the moderate GHSA-6jpm-p5cq-9q44, vulnerable range was 5.0.0-5.51.2).
   - `ws` nested per-parent (`react-native`, `@react-native/dev-middleware`,
     `@react-native/community-cli-plugin` > `metro`, `metro`, `react-devtools-core`, all ->
     `"7.5.14"`) rather than a blanket override, because `@expo/cli`/`@expo/ws-tunnel` need a
     separate `ws@^8.x` copy (already fixed to 8.23.1 by step 1) and a blanket override would have
     force-downgraded that copy outside its declared range. Fixes the high GHSA-37g9-w4hg-h9qr
     (memory exhaustion via unbounded pong responses), vulnerable range was 7.0.0-7.5.13.
3. Ran `npm install` to regenerate the lockfile, then re-ran `npm audit --omit=dev`.

After: 20 vulnerabilities, all moderate, all reducing to the same two root advisories (`glob`
<=14.0.5 and `minimatch` 7.0.0-11.0.7, GHSA-3g3m-2fjr-6pw4/qxr8-q827-836c/c6wh-w8c3-cv3g and
GHSA-g3hv-75wg-m249/c859-jr93-m5j4), reached only via `expo` -> `@expo/fingerprint` (a build-time
EAS/native-fingerprint CLI helper this project doesn't invoke - `expo start`/tests never call it)
and via `jest`'s own internal `glob`/`test-exclude` copies (devDependency-only normally, but the
hoisted copy is shared with the `@expo/fingerprint` path, which is why it still shows under
`--omit=dev`).

**Reachability check (the issue's first ask):** none of critical/high/remaining-moderate advisories
are reachable from the shipped app bundle. `cross-spawn`, `ws`, `node-forge` and `terser` are all
Node.js-only libraries (`child_process`, raw TCP sockets, filesystem globbing) that cannot run in
the Hermes/React Native JS engine on a device - every path to them goes through Expo CLI /
Metro bundler / React Native dev-middleware / Jest, i.e. tools that run on the developer's or CI
machine, never through code Metro actually bundles for `expo-router/entry`. Confirmed this for
every advisory via `npm ls <pkg> --all` (full parent chains captured above) before deciding
priority/fix order.

## How to use it
Nothing new to run; this only firms up `apps/mobile`'s existing dependency tree.
`npm audit --omit=dev` in `apps/mobile` should show 20 moderate, 0 high/critical going forward.
Issue #9's planned CI step (`npm audit --omit=dev --audit-level=high`) will pass against this
baseline and will fail loudly if a future dependency bump reintroduces a high/critical.

## Decisions and why
- Used `npx expo install --fix` first (not raw `npm audit fix`), per CLAUDE.md's Expo-managed-project
  guidance - it only moves versions Expo itself considers SDK-58-compatible, so it can't pick a
  version that breaks the Expo toolchain the way an unconstrained `npm audit fix --force` can.
- Used `overrides` (not `npm audit fix`) for the rest: explicit, reviewable in the diff, and
  reproducible on a clean `npm ci` - `npm audit fix` only edits the lockfile and the fix could
  silently regress on the next unrelated `npm install` if a consumer's declared range changed.
- Nested the `ws` override per-parent instead of a blanket override, specifically to avoid forcing
  the `@expo/cli`/`@expo/ws-tunnel` copy (which legitimately needs `ws@^8.x`) down to the patched
  `7.5.14` - that would have been outside its declared range and could have broken `expo start`'s
  tunnel/dev-middleware behavior. Verified with `npm ls ws --all` after the change that the two
  copies (7.5.14 for the `^7.x` consumers, 8.23.1 for `@expo/cli`) are both still present and both
  now outside their respective vulnerable ranges.
- Did **not** force-fix `glob`/`minimatch` (residual risk, see below): the only consumer still
  pulling vulnerable versions under `--omit=dev` is `@expo/fingerprint@0.21.9` (pinned by `expo`
  58.1.1's own `^0.21.9` range), which declares `glob: ^13.0.0` and `minimatch: ^10.2.2` -
  both ranges are entirely below the patched versions (`glob@14.0.6+`, `minimatch@11.0.8+`), so
  there is no semver-compatible fix. Checked whether a newer `@expo/fingerprint` fixes this
  (`npm view @expo/fingerprint versions`): even the latest `1.0.0-canary-*` builds (which `expo`
  58.1.1 can't pull anyway - it's pinned to the `0.21.x` line) still declare
  `minimatch: ^10.2.6`, inside the vulnerable range - upstream hasn't fixed this yet. Forcing an
  override to `glob@14.0.6`/`minimatch@11.0.8` would go outside `@expo/fingerprint`'s declared
  range on a package whose behavior we don't exercise or test (file-globbing semantics changed
  across major versions), so a silent break wouldn't be caught by this repo's test suite. Given
  severity is moderate and `@expo/fingerprint` is a build-time-only helper (native-build
  fingerprinting for EAS/`expo-updates`, never imported by the app's JS bundle, never invoked by
  `expo start`, `npm test`, or `npm run lint`/`typecheck`), accepting this as residual risk is
  lower-risk than forcing an untested major bump. Upgrade path once available: watch
  `@expo/fingerprint` releases (via future `expo install --fix` on a later SDK) for a version that
  moves off the vulnerable `glob`/`minimatch` ranges, or re-evaluate if this project ever starts
  using EAS Build/fingerprint-diffing, at which point the exposure assessment should be redone.

## Contracts other agents depend on
No RPC/API/env-var changes. `apps/mobile/package.json` gained a top-level `"overrides"` key -
anyone bumping `cross-spawn`, `terser`, `ws`, `react-native`, `metro`, or `react-devtools-core`
in a future PR should re-check whether these overrides are still needed/compatible (an override
silently pins a version even if the natural resolution would pick something newer).

## Not done / known gaps / unverified
- `glob`/`minimatch` (20 moderate advisories, all via `@expo/fingerprint` + shared jest internals)
  left as accepted residual risk - see "Decisions and why" above for the full reasoning and upgrade
  path. Per CLAUDE.md, accepting a risk needs the user's explicit OK recorded in the PR; flagged
  this clearly in the PR description for that sign-off.
- Did not touch `.github/workflows/` or add the CI audit step - that's issue #9's job, owned by a
  parallel agent in `.worktrees/chore-mobile-db-ci`.
- Verified `npm run lint`, `npm run typecheck`, and `npm test` all green after every change
  (final run: 17/17 test suites, 86/86 tests passing). Did not run the app on a simulator/device -
  not needed per the task (dependency-only change, `app.json` plugin addition only affects native
  prebuild, no rendered UI changed).
- Did not spawn or run a security review myself; a separate reviewer agent handles the mandatory
  security gate before merge.

## Notes for other agents
If a future SDK bump (`expo install --fix` on SDK 59+) naturally moves `@expo/fingerprint` past
the vulnerable `glob`/`minimatch` versions, the `cross-spawn`/`terser`/`ws` overrides in this file
may also become redundant (upstream may have bumped them on its own) - worth re-running
`npm audit --omit=dev` and pruning any override whose target package no longer resolves to a
vulnerable version anyway, to keep `package.json` minimal.
