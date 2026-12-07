---
title: Apple sign-in removed (Google-only social login for now)
type: fix
branch: fix/remove-apple-signin
pr: https://github.com/mutabalShawandar/wg-swiper/pull/55
status: done
date: 2026-12-07
security: SAFE @ 10b4c39
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- Removed the Apple branch of `apps/mobile/src/features/auth/social.ts`: `signInWithAppleNative`,
  the `visibleSocialProviders` store-rule helper, and `SocialProvider` narrowed to `'google'`.
  `signInWithProvider` now always uses the browser OAuth (PKCE) path.
- `SocialButtons.tsx`: `OFFERED`/`ICONS` are Google-only; no longer calls `visibleSocialProviders`.
- `errors.ts`: comment on `AuthCancelledError` no longer mentions the Apple sheet.
- `app.json`: dropped the `expo-apple-authentication` plugin and `ios.usesAppleSignIn`.
- `apps/mobile/package.json`/`package-lock.json`: `expo-apple-authentication` uninstalled.
- `supabase/config.toml`: removed `[auth.external.apple]` entirely.
- i18n (`en.json`/`de.json`): removed `auth.social.apple`; `consentNote` now mentions only Google.
- `apps/mobile/.env.example`, `docs/local-dev.md` ("Auth providers"), `docs/PLAN.md` (risks list):
  updated to Google-only, with a pointer to issue #54.
- Tests: removed the Apple-only cases from `__tests__/socialAuth.test.tsx` and
  `__tests__/authForms.test.tsx`; the rest now assert Google-only button text.
- Opened **issue #54** to track re-adding Apple before any App Store submission.

## How to use it
Nothing changes for callers: `useSocialSignIn()` / `SocialButtons` work the same, just offering
only Google. `SocialProvider` is now the literal type `'google'` — if Apple comes back, widen it
again rather than re-deriving it from scratch.

## Decisions and why
- Removed outright rather than hidden behind a flag: there's no Apple developer account to ever
  exercise the code, so it was untestable dead weight. The original implementation is preserved
  in git history on this branch for reference when #54 is picked up.
- This creates a **deliberate, tracked exception** to the CLAUDE.md guardrail "Sign in with Apple
  must exist if any other social login exists" (App Store 4.8). It is explicitly not a precedent
  for silently dropping the rule — issue #54 blocks App Store submission until it's restored.

## Contracts other agents depend on
- `SocialProvider` (`@/features/auth/social`) is now `'google'` only.
- No env/RPC/table contracts changed.

## Not done / known gaps / unverified
- Apple sign-in itself: not done, intentionally — tracked as issue #54, required before App Store
  submission since Google remains offered.
- Only lint/typecheck/Jest (108/108) were run; no simulator/device run (same long-standing gap as
  the original Apple implementation, which was never testable end-to-end either per its own
  `.agents` entry).

## Notes for other agents
- Don't re-add Apple ad hoc — read issue #54 first (needs a real Apple developer account/credentials).
- `visibleSocialProviders` is gone; if Apple returns, decide again whether that ordering helper is
  still the right shape now that there may be more providers.
