# API / DB contract

Generated types: `packages/shared/db-types.ts` (regenerate with `npm run db:types`).

## Tables

### `public.profiles`
One row per auth user, created automatically by trigger `on_auth_user_created` (`public.handle_new_user`, security definer).

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | = `auth.users.id`, cascades on delete |
| role | `user_role` (`seeker`\|`host`) | default `seeker`; set only via `complete_onboarding`, locked afterwards |
| display_name | text | 1-50 chars, nullable until onboarding |
| birthdate | date | nullable until onboarding; CHECK 18+ |
| bio | text | max 500 |
| locale | text | `de` (default) or `en` |
| onboarding_done | boolean | default false; set only via `complete_onboarding`. CHECK: true requires `birthdate` and `display_name` |
| created_at / updated_at | timestamptz | `updated_at` maintained by trigger |

RLS (authenticated only; `anon` has no access): select and update own row only (`id = auth.uid()`). No client insert (the signup trigger creates the row) and no client delete. Column grants: clients may update only `display_name`, `birthdate`, `bio`, `locale`; anything else fails with `42501`. Never expose another user's birthdate; future public views must show age only.

## RPCs

### `complete_onboarding(p_role user_role) returns void`
Security invoker wrapper over `private.complete_onboarding` (security definer, `search_path = ''`, in the non-exposed `private` schema); executable by `authenticated` only. Sets the caller's `role` and `onboarding_done = true`.
Call it after saving `display_name` and `birthdate`.

| Error | When |
|---|---|
| `23514` (check_violation) | `birthdate` or `display_name` still missing |
| `P0001` | onboarding already completed (role is locked) or no profile row |
| `22004` | `p_role` is null |
| `42501` | not authenticated |

```ts
await supabase.rpc('complete_onboarding', { p_role: 'seeker' });
```
Changing role after onboarding is not supported yet (needs its own RPC).

Convention: privileged (security definer) code goes in schema `private`; `public` exposes only security invoker wrappers. This keeps the Supabase security advisor clean.
