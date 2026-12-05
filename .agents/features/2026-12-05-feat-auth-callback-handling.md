---
title: Auth callback handling (recovery, email confirmation, strict param validation)
type: feature
branch: feat/auth-callback-handling
pr: PENDING (opened against main, see PR description for number/URL)
status: done
date: 2026-12-05
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
Issue #23: `wgswiper://auth/callback` only redirected home before this. It now actually handles
what Supabase sends it.

- `apps/mobile/src/features/auth/callback.ts` (new): `resolveAuthCallback(rawParams)`, a pure,
  directly unit-tested function that decides what the callback deep link means. Returns one of
  `{ kind: 'recovery' }`, `{ kind: 'signedIn' }`, `{ kind: 'noop' }`, or
  `{ kind: 'error', errorKey }`. Never trusts the URL's own `code`/`type` values as proof of
  anything: `code` is only ever exchanged through the Supabase SDK
  (`exchangeAuthCode` -> `supabase.auth.exchangeCodeForSession`), and whether the resulting
  session is a password-recovery one comes back from the SDK itself (`redirectType`, sourced
  from the PKCE verifier `resetPasswordForEmail()` stored locally, tagged `/recovery`) -- never
  from a URL parameter. A forged `?type=recovery` on an ordinary link has no effect, by
  construction, not by a check we added.
- `apps/mobile/src/features/auth/api.ts`: added `exchangeAuthCode(code)`, `hasActiveSession()`,
  `updatePassword({ password })`.
- `apps/mobile/src/features/auth/schemas.ts`: `callbackParamsSchema` (zod; coerces an
  array-valued query param, which some linking libs can produce, to its first value; unknown
  params are dropped, never forwarded) and `newPasswordSchema` (same min/max as `signUpSchema`'s
  password -- `PASSWORD_MIN`/72 -- not a new rule).
- `apps/mobile/src/features/auth/errors.ts`: `authErrorKey` gained cases for GoTrue's own error
  codes relevant here -- `otp_expired` (expired link), `flow_state_not_found` /
  `flow_state_expired` / `bad_code_verifier` / `pkce_code_verifier_not_found` / `access_denied`
  (invalid/already-used/wrong-device link), `same_password` (new-password screen). Same "never
  show the server's raw text" rule as every other auth error.
- `apps/mobile/src/features/auth/AuthCallbackScreen.tsx` (new): the route's screen component.
  Calls `resolveAuthCallback` once per mount, then either navigates (`/auth/new-password` for
  recovery, `/` for everything else so the existing guard decides consent/onboarding/app) or
  shows a translated error with a "back to sign in" button -- never a silent failure or a stuck
  blank screen.
- `apps/mobile/src/features/auth/NewPasswordScreen.tsx` (new): one password field (matches
  `SignUpScreen`'s shape, no second "confirm" field), `useUpdatePassword()` ->
  `supabase.auth.updateUser({ password })`, navigates to `/` on success (the recovery session is
  now an ordinary one; the guard takes it from there).
- `apps/mobile/src/features/auth/hooks.ts`: `useUpdatePassword()`.
- Routes: `app/auth/callback.tsx` now exports `AuthCallbackScreen` (was a bare
  `<Redirect href="/" />`); new `app/auth/new-password.tsx`. `app/_layout.tsx`: added
  `<Stack.Screen name="auth/new-password" />`, always reachable (same group as `auth/callback`
  and `legal/*`) -- needed because a recovery session makes `useAuthStatus()` session-shaped, not
  `signedOut`, so the screen must be reachable regardless of what the guard would otherwise show.
- `apps/mobile/src/features/auth/index.ts`: exports `AuthCallbackScreen`, `NewPasswordScreen`.
- i18n (`src/i18n/{de,en}.json`): `auth.newPassword.*` (title/subtitle/field/submit/
  errors.samePassword), `auth.callback.*` (loading/backToSignIn/errors.expired/
  errors.invalidLink). Key parity verified (`i18n.test.ts`).
- Tests: `__tests__/authCallback.test.tsx` (`resolveAuthCallback` unit tests covering recovery,
  signedIn/confirmation, URL-reported expiry, URL-reported revocation, failed-exchange-with-no-
  session = error, failed-exchange-with-a-session = benign noop, no-params = noop, array-valued
  param; plus a few `AuthCallbackScreen` render tests for navigation and the error UI),
  `__tests__/authNewPassword.test.tsx` (validation, success + navigation, `same_password`
  mapping), `__tests__/authErrors.test.ts` (+1 test covering the new error-code mappings).
  `__tests__/setup/supabaseMock.ts` gained `updateUser` and a `redirectType`-shaped default
  `exchangeCodeForSession` result.

## How to use it
- Nothing for other features to import directly -- this is entirely inside the `auth/callback`
  and `auth/new-password` routes and the guard's existing redirect-to-`/` behaviour.
- Local try-out: `cp apps/mobile/.env.example apps/mobile/.env` (fill in from
  `npx supabase status`), `npx expo start --web` from `apps/mobile`. Sign up, sign out, use
  "Forgot password?", then open the email in Mailpit (http://127.0.0.1:54324) -- the link lands
  on the new-password screen. To see the error screen directly without an email, open
  `/auth/callback?error=access_denied&error_code=otp_expired` in the running web build.
- `npm run lint && npm run typecheck && npx jest --ci` from `apps/mobile`.

## Decisions and why
- **Recovery vs. confirmation is decided by the SDK, not the URL.** `exchangeCodeForSession`'s
  response carries `redirectType: 'recovery' | null`, which `GoTrueClient` derives from the
  locally stored PKCE verifier (tagged at `resetPasswordForEmail()` time), never from the
  callback URL. This was the explicit ask in the issue ("use the SDK's own parsing/validation
  rather than hand-parsing the URL") and verified by reading the installed
  `@supabase/auth-js@2.118.0` source directly (`GoTrueClient.js`'s `_exchangeCodeForSession` and
  `getCodeChallengeAndMethod`/`storePKCEVerifier` in `lib/helpers.js`), not assumed from memory.
  A real local password-reset email was also sent via Mailpit during this task; its link's
  `redirect_to` query carried only `?code=...`, no `type` param at all -- confirming empirically
  that trusting a URL `type` was never an option here, not just an abundance of caution.
- **No separate "is this our own callback URL" check.** expo-router has already matched
  scheme+host+path before `AuthCallbackScreen` ever mounts; there is nothing further to validate
  about the URL's origin by the time params reach `resolveAuthCallback`. What *is* validated is
  the params' shape (zod) and, far more importantly, that `code` only ever becomes a session via
  the SDK's own exchange call -- never trusted as "a session" on its own.
  `exchangeCodeForSession(authCode: string)` takes only the code string, not a URL, so there was
  no raw-URL-into-the-SDK step to further restrict.
- **Benign double-delivery, not a scary error.** An OAuth code is normally exchanged by the
  browser session that started it (`social.ts`), but the OS can also deliver the same deep link
  to the app a second time. A PKCE code is single-use, so a second exchange attempt fails. If a
  session already exists at that point (a fresh `hasActiveSession()` read, not the cached store,
  to avoid a stale-closure false negative), that failure is treated as `noop`, not shown to the
  user. Only a failed exchange *with no existing session* is reported as the invalid/expired-link
  error.
- **One password field, no "confirm password".** Matches `SignUpScreen`'s existing shape
  (issue didn't ask for a new UI convention); same `PASSWORD_MIN`/72 rule via a shared schema
  constant, not a re-typed one.
- **`exchangeAuthCode`'s `redirectType` cast.** The installed `@supabase/auth-js`'s shipped
  `.d.ts` doesn't declare `redirectType` on `exchangeCodeForSession`'s return type yet, even
  though the implementation returns it (confirmed by reading the `.js` directly) -- a
  version-skew gap in the library's own types. Handled with a narrow, commented cast
  (`(data as unknown as { redirectType?: unknown })`) instead of `any`, plus a runtime
  `typeof === 'string'` check before trusting the value.

## Contracts other agents depend on
- Route `/auth/new-password` is always reachable (outside every `Stack.Protected` group), same
  as `/auth/callback` and `/legal/*`. Anything that restructures the root guard groups in
  `app/_layout.tsx` needs to keep it there.
- `AuthCallbackScreen`/`NewPasswordScreen` are exported from `@/features/auth` but aren't meant
  to be imported elsewhere -- they're route targets, not reusable UI.
- i18n: `auth.callback.*`, `auth.newPassword.*` (DE+EN, key-parity enforced by `i18n.test.ts`).
- `authErrorKey` (from `@/features/auth/errors`) gained the error-code cases listed above; any
  other screen that maps GoTrue errors through it now also gets translated text for them instead
  of falling through to `auth.errors.generic`.

## Not done / known gaps / unverified
- **No real email-confirmation link was exercised** (confirmations are off locally, per
  `docs/local-dev.md`, so sign-up never produces one to click). The `signedIn` outcome (used for
  confirmation, magic-link, and any other non-recovery code) was verified by: (a) unit tests
  feeding `resolveAuthCallback` a mocked `exchangeCodeForSession` result with
  `redirectType: null`, and (b) reading the `@supabase/auth-js` source directly to confirm
  `redirectType` is `null` for every flow except a tagged recovery one -- there is no
  confirmation-specific branch in the SDK to diverge from the generic "exchange succeeded, no
  recovery tag" path already covered. **The recovery path *was* exercised against a real local
  Supabase instance**: signed up a throwaway test account via the running web build, requested a
  password reset, read the real email from Mailpit, and confirmed its link is a PKCE
  `.../auth/v1/verify?token=...&type=recovery&redirect_to=...` URL whose final redirect carries
  only `?code=...` (no `type`) -- exactly the shape `resolveAuthCallback`/`exchangeAuthCode`
  handle. Did not complete the manual click-through into the running app itself: the dev web
  build's computed redirect URL did not match the port `expo start --web` was actually serving on
  (a pre-existing `Linking.createURL` behaviour under Expo web, not something this task changed),
  and the one-time code in the resulting URL is treated as a secret by the browser tool used for
  screenshots, so it couldn't be read out to hand to the app manually either. The throwaway test
  account was removed by a `supabase db reset --network-id local-network` after testing, so the
  local DB is back to seed state.
- **No device/simulator run.** Verified via `npx expo start --web` + Claude-in-Chrome against the
  real local stack (screenshots in `docs/screenshots/issue-23-auth-callback/`, referenced in the
  PR) plus the full Jest suite; no iOS/Android build.
- **The error screen's only recovery action is "back to sign in".** No dedicated "resend the
  reset link" button from the error screen itself (it routes to sign-in, which has its own
  "Forgot password?" link) -- kept to one simple, well-tested path rather than branching the
  error UI by what kind of link failed, since by the time it fails we often can't tell which
  kind it was (see `access_denied` case, which covers more than just expired-recovery).
- Root `package.json`, CI config, and `CLAUDE.md` were not touched.

## Notes for other agents
- Don't hand-parse the callback URL elsewhere or trust a `type`/`code` query param as proof of
  anything -- `resolveAuthCallback` is the one place that logic lives; extend it rather than
  duplicating it if a new callback case is ever needed (e.g. email-change confirmation, which
  also lands on this same deep link and currently falls into the generic `signedIn` bucket).
- `exchangeAuthCode`'s `redirectType` cast (see "Decisions" above) will become unnecessary once
  `@supabase/auth-js` ships updated types; feel free to remove the cast and comment then, but
  verify first (don't just delete it because it looks redundant).
