# Agent knowledge index

One line per entry, newest last: `- [title](path) – type – branch – one-line hook`. Maintained by the orchestrator when merging.

<!-- entries -->
- [Supabase local setup, base profiles migration, RLS test](features/2026-11-04-supabase-local-setup.md) – feature – feat/supabase-local-setup – local stack, `profiles` + RLS, `complete_onboarding` RPC, `private` schema convention, 26 pgTAP tests
- [Mobile app scaffold (Expo + Router + i18n + theme)](features/2026-11-04-mobile-scaffold.md) – feature – feat/mobile-scaffold – `apps/mobile` Expo SDK 58 tab shell, DE/EN i18n, theme, query/store/supabase stubs
- [Worktrees inside the repo, cleanup rule, review follow-ups](changes/2026-12-04-docs-worktree-rules.md) – change – docs/worktree-rules – `.worktrees/` location, delete-when-done rule, MCP prod limits, INDEX via reviewed PR
- [PROGRESS.md and the "always save progress" rule](changes/2026-12-04-docs-progress-file.md) – change – docs/progress-file – `PROGRESS.md`, push WIP early with explicit staging, containers only from main
- [P1 DB schema – profile photos, lifestyle tags, seeker prefs, listings (+ birthdate lock)](features/2026-12-04-db-profiles.md) – feature – feat/db-profiles – 6 owner-only tables, `wg_type`, photo reorder RPCs, path layout `<owner_id>/<file>`, 161 pgTAP tests
- [UI kit (design system) and Discover swipe card with mock data](features/2026-12-04-ui-kit-swipe-card.md) – feature – feat/ui-kit-swipe-card – `src/ui` components, `SwipeDeck` with like/pass buttons, reanimated 4.7.1, mock cards
