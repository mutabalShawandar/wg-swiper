---
title: UI kit (design system) and Discover swipe card with mock data
type: feature
branch: feat/ui-kit-swipe-card
pr: https://github.com/mutabalShawandar/wg-swiper/pulls (see PR "feat(ui): design system and swipe card with mock data")
status: done
date: 2026-12-04
security: pending
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `apps/mobile/src/ui/theme.ts`: extended palette (light + dark) with `onPrimary`, `like/onLike`, `pass/onPass`, `chip/onChip`, `placeholder/onPlaceholder`, `overlay/onOverlay`; `radii`; type scale `display|title|subtitle|body|label|caption`; `minTouchTarget` (48). Light-mode contrast ratios are noted in the file.
- `apps/mobile/src/ui/`: `Text` (variant + color token, `allowFontScaling` on), `Button` (`primary` | `secondary` | `icon`; icon variant requires `accessibilityLabel`; hit slop, 48pt min target, disabled/busy state), `Card`, `Chip` (non-interactive tag), `Photo` / `Avatar` (placeholder icon when no URI or load error). Barrel: `src/ui/index.ts`.
- `apps/mobile/src/features/discover/`:
  - `types.ts`: `DiscoverCard = SeekerCard | ListingCard`, `LifestyleTag`, `WgType`, `SwipeDirection`. View model only: age (no birthdate), city/district (no address/PLZ/coords), no email.
  - `mockCards.ts`: four fictional cards, no photos (placeholders render).
  - `DiscoverCardView.tsx`: static card UI. `SwipeableCard.tsx`: pan gesture + drag hints. `SwipeDeck.tsx`: stack, like/pass buttons, empty state. `DiscoverStates.tsx`: loading / error / empty. `useDiscoverFeed.ts`: placeholder hook returning mock data. `format.ts`: month/year date format.
  - `DiscoverScreen.tsx`: renders the deck (restart from empty state remounts it; demo only).
- i18n: `discover.*` keys in `src/i18n/{de,en}.json`.
- Tests: `__tests__/ui.test.tsx`, `swipeDeck.test.tsx`, `discover.test.tsx` (replaces the old placeholder test), `mockCards.test.ts`, extended `i18n.test.ts`. Jest setup in `__tests__/setup/jest.setup.js`.
- Deps: `react-native-reanimated` 4.7.1, `react-native-worklets` 0.13.0 (via `npx expo install`). No babel config needed: `babel-preset-expo` adds the worklets plugin automatically.

## How to use it
- `import { Button, Card, Chip, Photo, Avatar, Text, useTheme } from '@/ui';`
- `<Button variant="icon" icon="heart" accessibilityLabel={t('...')} onPress={...} />`
- `<SwipeDeck cards={cards} onLike={(card) => ...} onPass={(card) => ...} onRestart={...} />`
- Checks: `cd apps/mobile && npm ci && npm run lint && npm run typecheck && npx jest --ci`.

## Decisions and why
- Gesture: right = like, left = pass; commits past 30% of screen width or a horizontal fling > 800 pt/s in the drag direction; otherwise springs back. Pan only claims horizontal drags (`activeOffsetX` ±12, `failOffsetY` ±24).
- Uses the gesture-handler v3 hook API (`usePanGesture`) and `scheduleOnRN` from worklets (reanimated 4 style), with explicit `'worklet'` directives.
- Each top card is its own `SwipeableCard` keyed by id, so shared values reset per card without flicker.
- Like/Pass buttons commit instantly (no fly-out animation) so they behave identically for screen readers and with reduce motion. With OS reduce motion on, the drag has no rotation, no spring and no fly-out.
- Drag hint labels are hidden from screen readers; the card behind the top card is hidden from screen readers too.
- `GestureHandlerRootView` is placed inside `SwipeDeck` because the navigation root (`app/_layout.tsx`) has none and is not owned by this task.
- Jest: `react-native-reanimated/jest/resolver` + `setUpTests()`; `getUIRuntimeHolder` of worklets is stubbed because gesture-handler 3.3 calls it on import and the JS build used in Jest throws; `@expo/vector-icons` is mocked (font loading is native).

## Contracts other agents depend on
- `DiscoverCard` in `src/features/discover/types.ts` is the shape the future `get_discovery_feed` hook must map into. Money in whole euros, dates as `YYYY-MM-DD`, tags as `LifestyleTag` keys (labels from `discover.tags.<key>`), WG type as `WgType` (labels from `discover.wgType.<key>`).
- `useDiscoverFeed()` returns `{ cards, isLoading, isError, refetch }`; replace its body with the TanStack Query hook, the screen stays the same.
- `SwipeDeck` `onLike`/`onPass` receive the card; wire them to the `swipe` RPC later.
- i18n: new keys live under `discover.*`; both languages must keep identical keys (tested).

## Not done / known gaps / unverified
- NOT run on a simulator, emulator or device; only lint, typecheck and Jest. Gesture physics (threshold, velocity, spring, fly-out), the drag hints and reduce-motion behaviour are not tested in Jest and are unverified.
- `@expo/vector-icons` loads `expo-font`, which imports `expo-asset`; in this install `expo-asset` exists only nested under `node_modules/expo/`. Not verified whether Metro resolves it at runtime (the tab layout already used Ionicons before this task).
- `npx expo install --check` reports some unrelated existing packages slightly behind the SDK's expected patch versions; not changed here.
- Swipes are not persisted; mock data only; no real photos.
- Dark-mode contrast not measured.

## Notes for other agents
- Reuse `src/ui` components instead of raw `Text`/`Pressable`; `PlaceholderScreen` is unchanged.
- Recommended follow-up for the navigation-root owner: wrap `app/_layout.tsx` in `GestureHandlerRootView`; the local one in `SwipeDeck` can then stay (nesting is fine) or be removed.
- Running Prettier on whole folders rewrites CRLF checkouts to LF on Windows; only format files you changed.
