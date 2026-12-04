---
title: Mobile auth (email, Apple, Google) with session guard
type: feature
branch: feat/mobile-auth
pr: https://github.com/mutabalShawandar/wg-swiper/pull/21
status: done
date: 2026-12-04
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `apps/mobile/src/lib/supabase.ts`: client with `flowType: 'pkce'`, session in `createChunkedSecureStorage()` (web dev build falls back to AsyncStorage). Still throws on import if env is missing; also exports `supabaseUrl` / `supabaseAnonKey` (anon key is public by design).
- `apps/mobile/src/lib/secureStorage.ts`: Supabase storage adapter on `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), values split into 1800-char chunks (`<key>.n` + `<key>.<i>`), keys sanitised.
- `apps/mobile/src/features/auth/`:
  - `sessionStore.ts` (Zustand) + `useSession()` → `{ session, user, loading }`.
  - `AuthProvider.tsx`: `getSession` once, `onAuthStateChange`, `startAutoRefresh`/`stopAutoRefresh` on `AppState`, clears the query cache on `SIGNED_OUT`.
  - `api.ts` (all Supabase calls), `hooks.ts` (TanStack Query: `useOwnProfile`, `useSignIn`, `useSignUp`, `usePasswordReset`, `useSignOut`, `useSocialSignIn`), `schemas.ts` (zod), `errors.ts` (error → i18n key).
  - `social.ts`: Apple native on iOS (`expo-apple-authentication`, SHA-256 nonce, `signInWithIdToken`), otherwise browser OAuth with PKCE (`signInWithOAuth` + `expo-web-browser` + `exchangeCodeForSession`) for Google and Apple-on-Android. Checks the public `/auth/v1/settings` first and throws `ProviderNotConfiguredError` if disabled.
  - Screens: `SignInScreen`, `SignUpScreen` (18+ notice, three unchecked consent checkboxes: 18+, terms, privacy), `ForgotPasswordScreen`, `OnboardingPendingScreen`, `SignOutButton`, `SocialButtons`, `guard.tsx` (`useAuthStatus`, `AuthGate`).
  - `index.ts`: the public surface; other features import only from `@/features/auth`.
- Routes: `app/_layout.tsx` (GestureHandlerRootView, providers, `Stack.Protected` guards), `app/index.tsx` (AuthGate), `app/(auth)/{sign-in,sign-up,forgot-password}.tsx`, `app/onboarding.tsx` (placeholder), `app/auth/callback.tsx` (deep-link target, redirects to `/`).
- `src/ui/TextField.tsx`, `src/ui/Checkbox.tsx` (48pt targets, labels, inline errors).
- Settings tab: sign-out button (rest still placeholder).
- `supabase/config.toml`: `wgswiper://auth/callback` in `additional_redirect_urls`; `[auth.external.apple]` and `[auth.external.google]` disabled, ids/secrets via `env(...)`.
- Docs: `docs/local-dev.md` "Auth providers"; `apps/mobile/.env.example`.
- Deps (via `npx expo install` / npm): `expo-secure-store` ~58.0.3, `expo-apple-authentication` ~58.0.3, `expo-web-browser` ~58.1.0, `expo-crypto` ~58.0.9, `zod` ^4.6.7. `app.json`: plugins for secure-store, web-browser, apple-authentication; `ios.usesAppleSignIn`.

## How to use it
- `import { useSession, useOwnProfile, ownProfileQueryKey, SignOutButton } from '@/features/auth';`
- After `complete_onboarding` (P3): `queryClient.invalidateQueries({ queryKey: ownProfileQueryKey(user.id) })`; the guard then moves the user into the tabs.
- Local try-out: `cp apps/mobile/.env.example apps/mobile/.env`, fill in from `npx supabase status`, `npm run dev`. Reset mail: Mailpit.
- Tests: `jest.setup.js` mocks `@/lib/supabase` with `__tests__/setup/supabaseMock.ts` (`emitAuth`, `setProfile`, `fakeSession`, `resetSupabaseMock`); `__tests__/setup/renderWithProviders.tsx` wraps a fresh QueryClient; `jest.setup.js` also stubs `expo-linking` `createURL`, and `jest.afterEnv.js` raises the RNTL async timeout to 5 s. Checks: `npm run lint`, `npm run typecheck`, `npx jest --ci` (50 tests, 29 new).

## Decisions and why
- Guard = `useAuthStatus()` (`loading | signedOut | needsOnboarding | ready | error`) mapped to `Stack.Protected`; when a guard turns false the router falls back to `index`, which redirects. Deep links cannot skip sign-in or onboarding.
- SecureStore (chunked) over AsyncStorage: tokens in the keychain/keystore, not plain files; chunking because sessions exceed ~2 KB.
- Google via Supabase browser OAuth (PKCE), not a native Google SDK: no extra native module, same code path for Apple on Android.
- Apple is always listed when any other social provider is (`visibleSocialProviders`); Apple requests the email scope only (name comes from onboarding).
- Social buttons on sign-up require the same consents; on sign-in a note says creating an account with Apple/Google means accepting terms, privacy and 18+.
- Password reset answers neutrally (no account enumeration). Sign-up "user exists" is shown (with confirmations off the server reveals it anyway).
- Server error messages are never displayed raw; tokens and passwords are never logged.

## Contracts other agents depend on
- Env (names only): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Supabase side: `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`.
- Redirect URL: `wgswiper://auth/callback`.
- Route `app/onboarding.tsx` is the onboarding entry the guard redirects to; P3 may replace its contents or turn it into a folder/stack with the same `/onboarding` path (update the `Stack.Screen name` in `app/_layout.tsx` if the name changes).
- Query key: `['auth', 'ownProfile', userId]` (`ownProfileQueryKey`), selecting `id, onboarding_done` only.
- i18n: `auth.*` (fields, signIn, signUp, reset, social, signOut, onboarding, guard, validation, errors) in DE and EN.

## Not done / known gaps / unverified
- No device, simulator or emulator run; only lint, typecheck and Jest. Navigation transitions, keyboard handling and dark-mode contrast of the new screens are unverified.
- Apple and Google sign-in are not tested end to end (providers disabled, no credentials); Jest covers only the JS glue with mocked native modules. Native Apple needs an iOS dev build.
- No sign-up against the local stack was run in this task (unit tests use the mocked client).
- Completing a password reset (deep link → set new password screen) is not built: the callback route only redirects home. Email-confirmation links (prod) also land there without an exchange. Follow-up needed before enabling confirmations.
- Consent is not persisted server-side (no consents table/version yet); terms/privacy texts are placeholders. Needs a DB follow-up for GDPR records.
- Expo Go redirect URLs are not allow-listed (add locally if needed).

## Notes for other agents
- Never import `@/lib/supabase` in a test without the global mock (it throws without env); the mock is already wired in `jest.setup.js`.
- Use `useSession()` for the user id; don't call `supabase.auth.getUser()` in components.
- `SwipeDeck` still has its own `GestureHandlerRootView`; nesting is fine, it can be removed later.
