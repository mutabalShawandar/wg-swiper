---
title: Least-privilege .mcp.json committed (closes #8)
type: change
branch: chore/mcp-least-privilege
pr: https://github.com/mutabalShawandar/wg-swiper/pull/50
status: done
date: 2026-12-05
security: SAFE
---
<!-- Public repo. Names only, never values: no keys, tokens, URLs with secrets, logs, emails or personal data. -->

## What was built (and where)
- `/.mcp.json` (repo root) — now tracked and committed. Defines two MCP servers per `docs/PLAN.md`'s "Local development & MCP" table:
  - `supabase-local`: `http://localhost:54321/mcp`, full dev permissions, local only.
  - `supabase` (cloud/prod): `https://mcp.supabase.com/mcp?project_ref=<YOUR_PROD_PROJECT_REF>&read_only=true&features=docs,development` — explicitly no `database`, `debugging`, `account`, `functions` or `branching` features.
  - No `supabase-staging` entry (spec says add only once a staging project exists).
- `docs/local-dev.md` — new "`.mcp.json` (committed, WP 0.4 / issue #8)" section documenting the two entries and a checklist of what the repo owner still needs to do before the cloud entry is usable.

## How to use it
- Local: works as soon as the local stack is running (`npm run db:start` from the repo root/main checkout). Claude Code (or any MCP client reading project `.mcp.json`) should pick up `supabase-local` automatically.
- Cloud: not usable yet — the URL has a placeholder `project_ref` and no OAuth session. See "Not done / known gaps" below.

## Decisions and why
- Replaced the previously-untracked, overly-broad local `.mcp.json` (no `project_ref`, no `read_only`, `account`+`functions`+`branching` enabled against what would be prod) with the scoped version — this is exactly the follow-up issue #8 asked for from the security review of #2.
- Used a loud, unmistakable placeholder (`<YOUR_PROD_PROJECT_REF>`) rather than inventing or guessing a real-looking ref, since no real Supabase Cloud project exists yet / none was shared with this agent.
- Did not add OAuth tokens or any credential to the file — cloud auth for the `supabase` entry is OAuth-only, set up by a human in their own MCP client, per `docs/PLAN.md`.
- Checked `.gitignore` and `git check-ignore -v .mcp.json` (root): the file was never actually gitignored, just untracked — so no `.gitignore` change was needed. Nothing else in `.gitignore` was touched.

## Contracts other agents depend on
- File name/path: `.mcp.json` at repo root, now tracked — don't reintroduce an untracked/local copy of this exact file; local-only MCP overrides belong in `.mcp.json.local`-style files or user config, not this one.
- Server names `supabase-local` / `supabase` are the stable identifiers other docs (`docs/PLAN.md`, `docs/local-dev.md`) refer to. A future `supabase-staging` entry should follow the same `features=` query-param convention.

## Not done / known gaps / unverified
- **Cannot verify the cloud entry actually works**: no real Supabase Cloud project exists, so `<YOUR_PROD_PROJECT_REF>` is unfilled and the OAuth flow was never exercised. This agent cannot and must not authenticate it (per task instructions) — the repo owner must: (1) fill in the real `project_ref`, (2) run the OAuth flow themselves in their MCP client, (3) confirm their MCP client (Claude Code or otherwise) actually loads this `.mcp.json` and that `supabase-local` still connects.
- Confirmed only: the JSON is syntactically valid (two top-level `mcpServers` entries, each `{"type":"http","url":...}`), and the shape matches the one previously-untracked example in this repo and the schema implied by `docs/PLAN.md`'s MCP table. Did not find a separate formal JSON-schema file for `.mcp.json` in this repo or vendored from Supabase/Claude Code to validate against beyond that.
- Did not test that `supabase-local` actually connects (would require the local stack running and is outside this task's scope per the orchestrator's instructions — config file only, no runtime verification performed by this agent).
- Security review not yet run — pending a separate reviewer agent per the mandatory gate.

## Notes for other agents
- Don't copy a locally-running `.mcp.json` with broad features into a commit without rescoping it this way — that's what triggered issue #8 in the first place.
- If a staging Supabase project is created later, add `supabase-staging` with `read_only=true&features=docs,database,debugging,development` per `docs/PLAN.md`, in its own task/PR.
