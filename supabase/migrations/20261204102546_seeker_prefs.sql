-- Search preferences of a seeker (one row per seeker). The point is the
-- seeker's search centre and is private: only the owner can read it.

create table public.seeker_prefs (
  profile_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  city text not null check (char_length(btrim(city)) between 1 and 80),
  location extensions.geography(point, 4326),
  radius_km smallint not null default 10 check (radius_km between 1 and 100),
  budget_min integer not null default 0 check (budget_min between 0 and 10000),
  budget_max integer not null check (budget_max between 0 and 10000),
  move_in_from date,
  move_in_to date,
  -- null = open-ended / unbefristet
  stay_months smallint check (stay_months between 1 and 120),
  preferred_wg_types public.wg_type[] not null default '{}'
    check (cardinality(preferred_wg_types) <= 10 and array_position(preferred_wg_types, null) is null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seeker_prefs_budget_order check (budget_min <= budget_max),
  constraint seeker_prefs_move_in_order check (move_in_from is null or move_in_to is null or move_in_from <= move_in_to)
);

create trigger seeker_prefs_set_updated_at
  before update on public.seeker_prefs
  for each row execute function public.set_updated_at();

alter table public.seeker_prefs enable row level security;

revoke all on public.seeker_prefs from anon, authenticated;
grant select, delete on public.seeker_prefs to authenticated;
grant insert (profile_id, city, location, radius_km, budget_min, budget_max,
              move_in_from, move_in_to, stay_months, preferred_wg_types)
  on public.seeker_prefs to authenticated;
-- profile_id is in the update grant only because PostgREST upserts put every
-- sent column into ON CONFLICT DO UPDATE SET; the policy's WITH CHECK pins it
-- to auth.uid(), so it can never actually change hands.
grant update (profile_id, city, location, radius_km, budget_min, budget_max,
              move_in_from, move_in_to, stay_months, preferred_wg_types)
  on public.seeker_prefs to authenticated;

create policy "seeker_prefs_select_own" on public.seeker_prefs
  for select to authenticated
  using ((select auth.uid()) = profile_id);

-- Only onboarded seekers write prefs. The role is locked at onboarding, so a
-- host can never own a seeker_prefs row.
create policy "seeker_prefs_insert_own_seeker" on public.seeker_prefs
  for insert to authenticated
  with check ((select auth.uid()) = profile_id and (select private.is_onboarded_as('seeker')));

create policy "seeker_prefs_update_own_seeker" on public.seeker_prefs
  for update to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id and (select private.is_onboarded_as('seeker')));

create policy "seeker_prefs_delete_own" on public.seeker_prefs
  for delete to authenticated
  using ((select auth.uid()) = profile_id);
