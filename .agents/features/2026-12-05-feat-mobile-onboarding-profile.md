---
title: Mobile onboarding wizard, profile edit, photo upload UI
type: feature
branch: feat/mobile-onboarding-profile
pr: https://github.com/mutabalShawandar/wg-swiper/pull/29
status: done
date: 2026-12-05
security: SAFE @ 18e58d2b08d0a9188bf9fa766badcddab6241a98
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `apps/mobile/src/features/onboarding/` — 4-step wizard (`OnboardingWizard.tsx`, `BasicsStep.tsx`,
  `PrefsStep.tsx`, `TagsStep.tsx`, `PhotosStep.tsx`, `types.ts`, `hooks.ts`, `index.ts`): role
  (seeker/host), display name + birthdate, seeker search prefs (city, budget, move-in date, WG-type
  preference), lifestyle tags, photos. Host role skips the prefs step. Step 1 is saved immediately
  (`useSaveBasics`) so it survives the user closing the app mid-wizard; Finish calls
  `complete_onboarding` then (seeker only) upserts `seeker_prefs` then (if any picked)
  `setProfileTags`, in that order because `seeker_prefs` writes require an already-onboarded
  seeker. Mounted at `apps/mobile/app/onboarding.tsx` (replaces the old placeholder).
- `apps/mobile/src/features/profile/` — profile edit screen and photo manager:
  - `schemas.ts` — zod schemas mirroring DB CHECK constraints (18+ birthdate, string lengths,
    budget range, ISO date format for the optional move-in date).
  - `api.ts` — all Supabase access for this feature (profiles, seeker_prefs, profile_tags,
    profile_photos tables + lifestyle_tags reference data + Storage SDK calls). No component calls
    Supabase directly.
  - `hooks.ts` — TanStack Query hooks per concern (`useFullProfile`, `useSeekerPrefs`,
    `useLifestyleTags`, `useProfileTags`, `useProfilePhotos`, mutations for each).
  - `ProfileEditScreen.tsx` — Basics, Lifestyle tags, Search preferences (seeker only), Photos,
    each its own card with its own save button, loading/error/empty states. Mounted at
    `apps/mobile/app/(tabs)/profile.tsx`.
  - `PhotoManager.tsx` — pick from library / take photo (`expo-image-picker`), upload, reorder via
    left/right icon buttons (not drag-only — satisfies "swipe actions also available as buttons"),
    delete, with per-action loading/error state.
  - `TagPicker.tsx`, `WgTypePicker.tsx` — multi-select chip pickers built on the new selectable
    `Chip`.
- `apps/mobile/src/ui/Chip.tsx` — extended with optional `onPress`/`selected` props: given
  `onPress`, renders as an `accessibilityRole="checkbox"` toggle; otherwise unchanged read-only
  `accessibilityRole="text"` chip (used elsewhere for tags on cards).
- `apps/mobile/src/i18n/de.json`, `en.json` — added `wgType.*`, `profile.*`, `onboarding.*`
  namespaces, DE and EN in lockstep (the repo's `i18n.test.ts` asserts key-set parity).
- `apps/mobile/app.json` — added the `expo-image-picker` plugin with German permission strings
  (`NSPhotoLibraryUsageDescription`/`NSCameraUsageDescription` equivalents).
- Tests: `__tests__/profileSchemas.test.ts`, `__tests__/onboarding.test.tsx`,
  `__tests__/profile.test.tsx` (rewritten), `__tests__/ui.test.tsx` (new Chip case),
  `__tests__/setup/supabaseMock.ts` (generalized from a single-table mock to a generic
  chainable table/RPC/storage mock, kept backward compatible with existing callers).
- Dependencies added (`apps/mobile/package.json`, via `npx expo install`): `expo-image-picker`,
  `react-native-web`, `@expo/metro-runtime` (the latter two were missing entirely — needed to get
  Expo web preview running at all, not onboarding-specific, but required to produce screenshots).

## How to use it
- `OnboardingScreen` export from `@/features/onboarding`, `ProfileEditScreen`/`PhotoManager` from
  `@/features/profile` — both already wired into the route files, nothing else needs to import
  them directly.
- Lint/typecheck/tests: `npx eslint .`, `npx tsc --noEmit`, `npx jest --ci` from `apps/mobile`.
  All green at the final commit (16 suites / 74 tests).
- Manual run: `npx expo start --web` from `apps/mobile` (needs `react-native-web` +
  `@expo/metro-runtime`, now in `package.json`). Sign up a fresh account on the local stack
  (email confirmation is off locally per `supabase/config.toml`) to exercise the real onboarding
  wizard end to end, or use the seeded `seeker.test@wg-swiper.local` / `host.test@wg-swiper.local`
  accounts documented on the `feat/db-storage-photos` branch if those migrations/seeds are applied
  locally.

## Decisions and why
- **Photo storage contract: coded directly against the real PR #27 contract, not a placeholder.**
  My task brief's placeholder (`upload_profile_photo`/`delete_profile_photo` RPCs) was never
  implemented — there is no RPC for photo upload/delete and the brief's own reasoning (an RPC
  can't carry multipart file bytes) ruled it out independently before I saw PR #27's diff. What
  this branch actually does, confirmed against `gh pr diff 27` on `feat/db-storage-photos`
  (not yet merged to `main` as of this writing, pending its own security review):
  - Bucket `profile-photos` (private, 5 MiB limit, `image/jpeg`/`image/png`/`image/webp` only —
    matches this branch's `ALLOWED_PHOTO_EXTENSIONS`).
  - Path `<profile_id>/<uuid>.<ext>`, matching the storage object-name CHECK regex
    (`^[0-9a-f-]{36}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$`).
  - Client calls the Storage SDK directly (`upload`, `createSignedUrls`, `remove`), authorized
    entirely by `storage.objects` RLS — no RPC wrapper. After a successful upload the client
    inserts the `profile_photos` row itself (same shape as the existing P1 table).
  - Delete is **just** `profile_photos.delete().eq('id', ...)` — no explicit `storage.remove()`
    call. A server-side `after delete` trigger (`private.cleanup_profile_photo_object`, PR #27)
    removes the matching `storage.objects` row. The only place this branch still calls
    `storage.remove()` explicitly is the upload-failure rollback path (metadata insert failed
    after the blob was already uploaded) — there's no row yet in that case, so no trigger fires,
    and the orphaned object needs manual cleanup.
  - Reused the existing P1 `profile_photos` table and `reorder_profile_photos` RPC as-is; did not
    redefine either.
  - Because PR #27 isn't merged yet, this branch's photo upload/delete/view code will fail against
    a `main` checkout that hasn't applied `feat/db-storage-photos`'s migrations (no bucket exists).
    This is a soft merge-order dependency: land #27 first, or apply its migrations locally before
    testing photos end to end. Everything else in this PR (onboarding basics/prefs/tags, profile
    edit minus photos) works independently of #27.
- Reused the selectable-`Chip` component for both lifestyle tags and WG-type preference instead of
  building two separate picker widgets from scratch.
- `TagPicker` renders `label_de`/`label_en` straight from the `lifestyle_tags` catalog rather than
  through i18n keys, since the catalog is already bilingual data, not UI copy.
- UUID generation for photo paths uses `expo-crypto`'s `getRandomBytes` rather than
  `crypto.randomUUID`, which isn't reliably available under Hermes.
- `ProfileEditScreen`'s per-card sub-components (`TagsCard`, `SeekerPrefsCard`) are split into an
  outer "loading-gate" wrapper and an inner `*Loaded` component that only mounts once its query
  data is ready, using a lazy `useState` initializer instead of a `useEffect` that calls
  `setState` — avoids the `react-hooks/set-state-in-effect` lint rule and the extra render it
  would cause.

## Contracts other agents depend on
- Public surfaces: `@/features/onboarding` exports `OnboardingScreen`; `@/features/profile`
  exports `ProfileEditScreen`, `PhotoManager`, `TagPicker`, `WgTypePicker`, all hooks listed above,
  the mutation functions (`saveBasics`, `completeOnboarding`, `upsertSeekerPrefs`,
  `setProfileTags`), `WG_TYPES`/`WgType`, `MAX_PHOTOS`, and the zod schemas/types.
- i18n namespaces added: `wgType.*` (top-level, keyed by the `wg_type` enum values), `profile.*`,
  `onboarding.*`. DE and EN have identical key sets (enforced by the existing `i18n.test.ts`).
- Photo contract consumed (see Decisions): bucket `profile-photos`, path
  `<profile_id>/<uuid>.<ext>`, no RPC, delete-cascade via server-side trigger. If
  `feat/db-storage-photos` renames the bucket or changes the path shape before merge, update
  `apps/mobile/src/features/profile/constants.ts` (`PROFILE_PHOTO_BUCKET`) — it's the single
  source of truth for the bucket name in this codebase.
- `Chip` (`apps/mobile/src/ui/Chip.tsx`) now has an optional selectable mode (`onPress`/`selected`
  props); existing read-only usages are unaffected (no props changed, just added).

## Not done / known gaps / unverified
- Not tested against a real iOS/Android device or simulator — none is installed on this machine.
  All screenshots (`01`–`08` below) are from `npx expo start --web`.
- Photo upload/reorder/delete were **not exercised** in the browser screenshot pass: picking a
  file triggers a native OS file-picker dialog that isn't drivable through the Chrome automation
  tool used here. The empty-state UI (pick/take buttons, empty message) is screenshotted and
  manually reviewed; the upload/reorder/delete code paths themselves are covered by
  `profile.test.tsx`'s mocked Supabase client and by manual code review against PR #27's contract,
  not by an end-to-end run with a real image.
- iOS photo library picks can return HEIC images; the `profile-photos` bucket only allows
  jpeg/png/webp. `uploadProfilePhoto` currently passes whatever `mimeType` the picker reports
  straight through as `contentType` with no client-side conversion or rejection — an HEIC pick
  would fail server-side with a storage error (which is caught and shown as a generic upload-error
  message, just without a specific "wrong format" message). A follow-up could add
  `expo-image-manipulator` to normalize to JPEG before upload, or at least give a clearer error for
  disallowed MIME types.
- This branch does not touch issue #22 (server-side storage of the 18+/terms/privacy consent
  already collected at sign-up) — out of scope per the task brief, left for that issue.
- Local Supabase stack was not freshly `db reset` for this task (the sandbox denied that command
  when I attempted it mid-task); testing instead ran against whatever migrations were already
  applied from prior sessions, plus a live sign-up against the real stack during the screenshot
  pass, which is what actually confirms `complete_onboarding`/`seeker_prefs`/`profile_tags` writes
  work end to end.
- Root `package.json`, CI config, the navigation root, and `CLAUDE.md` were not touched, per the
  task's hard rule — no reason to request a change there was found.

## Notes for other agents
- Screenshots (8, Expo web, `723x916`): sign-up → onboarding steps 1–4 (basics, search
  preferences, lifestyle tags, photos-empty) → finished profile edit screen (basics + tags, then
  scrolled to search-prefs + photos), saved at
  `C:\Users\OMARTR~1\AppData\Local\Temp\claude\s\218926193210\scratchpad\screenshots-issue-25\`
  as `01`…`08` (see file names for which screen each is). This is a session-scratch path, not
  inside the repo — it will not survive indefinitely; the PR description has the same path and
  descriptions for the reviewer to pull from before it's cleared.
- If `feat/db-storage-photos` (issue #26 / PR #27) merges with a **different** bucket name or path
  shape than documented above, only `constants.ts`'s `PROFILE_PHOTO_BUCKET` and the path-building
  line in `api.ts`'s `uploadProfilePhoto` need to change — everything else (RLS-driven, no RPC) is
  structurally already aligned with that branch's approach.
- The generalized `supabaseMock.ts` (chainable `from()`/`rpc()`/`storage` builder) is reusable for
  any future feature test that needs to mock more than one table — the old `setProfile`/
  `profileResult` helpers still work unchanged for existing tests.
