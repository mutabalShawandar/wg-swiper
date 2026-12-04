# CLAUDE.md – WG Swiper

Tinder-style app for shared flats (WG) in Germany: seekers and hosts swipe, mutual like = match + chat. iOS + Android. Full plan: `docs/PLAN.md` (read it before starting any task). Current state and next steps: `PROGRESS.md` (read it first in every session).

## Stack
- Mobile: Expo (React Native) + TypeScript + Expo Router, in `apps/mobile`
- Backend: Supabase. **Local via Docker for dev** (`supabase start`), **Supabase Cloud (EU) for prod**
- DB changes only through SQL migrations in `supabase/migrations`. Never edit the cloud schema by hand.
- i18n: German (default) + English. No hardcoded UI strings.

## Git & GitHub rules
- Before any `git push` or `gh` command run `gh auth switch --user mutabalShawandar` and confirm with `gh auth status`. Commit with that account's identity (set repo-local `user.name`/`user.email`, never global).
- `main` is always working. **Never commit directly to `main`.** Everything lands via a branch merge.
- Branch names: `feat/…`, `fix/…`, `chore/…`, `docs/…`, `test/…`.
- Every task = one branch = one git worktree at `.worktrees/<branch-name-with-dashes>` **inside this repo**. `.worktrees/` is gitignored; never create worktrees outside the project folder.
  ```
  git worktree add .worktrees/feat-mobile-auth -b feat/mobile-auth main
  ```
- Tools run from the repo root (linters, test runners, file searches) must ignore `.worktrees/` so they don't pick up other branches' copies.
- Commits: small, focused, Conventional Commits (`feat(auth): add Apple sign-in`). Commit often, never lump unrelated changes. Never skip hooks, never force-push `main`.
- Merge into `main` with a PR (`gh pr create`) and squash or rebase merge; rebase on `main` first and resolve conflicts in the branch. Delete the branch (local and remote) after merge.
- **Delete a worktree as soon as it can be deleted**: its branch is merged or its PR closed, `git status` in it is clean, every commit is pushed, and no agent or review is still using it. Then `git worktree remove .worktrees/<name>` and `git worktree prune`. Stop any local stack started from it first. Never `--force`-remove a worktree with uncommitted work. On Windows, if removal fails with "Filename too long" (deep `node_modules`), and **only for a path under `.worktrees/`**, first re-check that `git -C <path> status --porcelain` and `git -C <path> log @{u}..` both print nothing, then delete the folder with `node -e "require('fs').rmSync('<path>',{recursive:true,force:true})"` and run `git worktree prune`. This bypasses git's safety checks, so never use it on any other path.
- Never commit secrets, `.env*` (except `.env.example`), service-role keys, or generated build output.
- If a secret is ever committed or pushed, **rotate it immediately**; a removal commit is not enough (the repo is public and history is cached).
- Public repo: assume everything committed is world-readable.

## Parallel work protocol
When the user says "work on X" / names tasks:
1. Pick (or confirm) **two tasks that do not depend on each other** and touch **different files/folders** (see work packages in `docs/PLAN.md`). If they conflict or depend on each other, say so and propose a different pairing.
2. Spawn **2 agents**, each with `isolation: "worktree"` on its own branch. Whatever creates the worktree, it must end up inside this repo and gitignored (`.worktrees/<branch-name-with-dashes>`); if the agent tool puts it elsewhere, create the worktree yourself at that path and hand the agent its path instead. Give each a self-contained prompt: goal, branch name, allowed folders, acceptance criteria, and these rules.
3. Agents work only inside their own worktree and allowed folders. They must not edit shared root files (root `package.json`, CI, navigation root, `CLAUDE.md`) unless the task is explicitly about them. If they need such a change, report it instead.
4. Each agent commits and pushes work in progress early and often (so a stopped session loses nothing) and finishes with: lint + typecheck + tests green, committed, pushed, PR opened against `main`.
5. **Security gate (mandatory):** a task is NOT finished until a separate **security specialist agent** has reviewed the task's diff and explicitly reported it **safe**. See "Security review gate" below. No safe verdict = no merge.
6. The orchestrating session reviews both PRs, merges them to `main` one at a time (rebase the second on the updated `main`), runs checks on `main`, then cleans up worktrees/branches.
7. DB ↔ mobile contract: DB tasks end by regenerating types and documenting RPC signatures in `docs/api.md`; mobile tasks code against that doc.

## Team knowledge (`.agents/`)
- Agents are a team. `.agents/` (see `.agents/README.md`) is the shared memory: `features/`, `changes/`, `fixes/`, `guides/`, `decisions/`, indexed in `.agents/INDEX.md`.
- **Start of every task:** read `.agents/INDEX.md` and the entries for your area; check `gh pr list` for overlapping work. Reuse, don't rebuild. Overlap or conflict → stop and tell the orchestrator.
- **End of every task:** commit one entry (`.agents/<type>/YYYY-MM-DD-<branch-slug>.md`, from `.agents/templates/entry.md`) on your branch, covering what was built and where, how to use it, decisions, contracts others depend on, and what is unverified or not done.
- Task branches never edit `INDEX.md`; after merging, the orchestrator adds the index lines in its own reviewed `docs/…` PR (link lines only, never a direct commit to `main`). The entry is reviewed in the security gate (no secrets).
- Every agent prompt the orchestrator writes must include these two rules and tell agents who their teammates are, what folders they own, and what they must not touch.

## Progress file (`PROGRESS.md`)
- `PROGRESS.md` at the repo root always says where the project stands: phase/milestone, what is done (with PR numbers), what is in progress (task, issue, branch/worktree, status), next steps, and blockers. A new session must be able to continue from it alone.
- **Always save progress and next steps there.** The orchestrator updates it at the start and end of every session, whenever a task starts, stops, gets blocked or merges, and before any long-running or risky step. Don't wait until the end: a session can stop at any time.
- Changes land through a `docs/progress-…` PR (it may be batched with `INDEX.md` lines) and go through the security gate like any other PR; never commit to `main` directly. Until that PR merges, keep the update committed and pushed on its branch so it is not lost.
- Task agents don't edit `PROGRESS.md` (parallel branches would conflict). They save their own progress by committing and pushing work in progress early and often on their branch (branches are public: stage files explicitly, never `git add -A` / `git add .`, check `git diff --cached` first; WIP must never contain secrets, `.env*` or a local `.mcp.json`), and keep "done / next steps / unverified" current in their PR description and `.agents/` entry; the orchestrator copies the summary into `PROGRESS.md`.
- Public repo: no secrets, keys, personal data or customer details in `PROGRESS.md`.

## Security review gate
- Applies to **every task, every PR**, including docs and config changes (they can leak secrets or widen permissions).
- The reviewer is a **separate agent from the one that wrote the code** (fresh context, never self-review). It audits the branch diff against `main` plus any code it touches.
- It checks at least: secrets or keys in code/history/config, RLS and policies on new or changed tables, `security definer` functions (`search_path`), input validation, auth/session handling, storage policies, exposure of other users' personal data (location, birthdate, email), dependency risk, MCP/CI permission scope, and GDPR/store-policy impact. Supabase advisors (security) must show no new findings for DB tasks.
- The reviewer must end with an explicit verdict: **SAFE** or **NOT SAFE** with a findings list (severity, file:line, fix).
- NOT SAFE → the author fixes on the same branch → a fresh review runs again. Repeat until SAFE. Findings are never waived silently; accepting a risk needs the user's explicit OK, recorded in the PR.
- The SAFE verdict is pasted into the PR description (reviewed commit SHA included). Any new commit after the verdict invalidates it and requires re-review.
- The orchestrator must not merge, and must not report a task as done to the user, without a SAFE verdict for the current head commit.

## Supabase workflow
- Start local stack (Docker must be running) on the loopback-only network by default, because plain `supabase start` binds to `0.0.0.0` and the local MCP has no auth: see `docs/local-dev.md` ("Loopback-only network"). Reset with seed: `supabase db reset`.
- **Containers start only from the main checkout, never from a worktree.** `supabase start` / `stop`, `docker compose up` and anything else that creates long-running containers run only in the repo root with `main` checked out; the orchestrator owns the local stack. Worktrees use the running stack: a DB task applies its branch's migrations with `npx supabase db reset --network-id local-network` and runs `npx supabase test db` from its worktree (reset recreates only the DB container, inside the existing stack), but never starts or stops the stack. If the stack is down or broken, report it to the orchestrator instead of starting one.
- Create migration: `supabase migration new <name>`; keep migrations small, idempotent-safe, and forward-only.
- After schema changes: `supabase gen types typescript --local > packages/shared/db-types.ts`.
- **Every table has RLS enabled** with explicit policies. Match creation, deletion of accounts, and other privileged actions go through `security definer` functions with `set search_path = ''`.
- Add pgTAP tests in `supabase/tests` for every policy and RPC.
- Prod: migrations are pushed with `supabase db push` (via CI) only from `main`. Never run destructive SQL against prod from a dev machine.
- Env: local keys come from `supabase status`; app config via `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The service-role key is never shipped in the app.

## Code conventions
- TypeScript strict; no `any` without a comment explaining why.
- Feature-folder structure: `apps/mobile/src/features/<feature>/…`. Features don't import each other's internals; share via `src/ui` or `src/lib`.
- Data access through TanStack Query hooks per feature; no raw Supabase calls inside components.
- Validate external input with zod. Handle loading, empty, and error states in every screen.
- Accessibility: labels on touchables, dynamic type, sufficient contrast, swipe actions also available as buttons.
- Keep files small and focused; match existing style; run formatter (Prettier) and ESLint before committing.
- Comments explain *why*, not *what*.

## Product guardrails (non-negotiable)
- 18+ only; block, report, unmatch, and account deletion must always work (App Store / Play requirement).
- GDPR: collect minimal data, explicit consent, data export + deletion, EU hosting.
- Never expose another user's exact location, birthdate, or email; show city/district and age only.
- Sign in with Apple must exist if any other social login exists.

## Definition of done
A `.agents/` entry is committed; a security specialist agent reviewed the final commit and reported **SAFE**; lint, typecheck, unit tests, and pgTAP tests pass; DE and EN strings present; RLS verified for any new table; docs updated (`docs/api.md` or PLAN); PR description says what changed and how to test; after merge, `PROGRESS.md` reflects it.

## Useful commands (fill in as scaffolding lands)
```
npm run dev:mobile      # expo start
npm run db:start        # supabase start
npm run db:reset        # supabase db reset
npm run db:types        # regenerate TS types
npm run lint && npm run typecheck && npm test
```
