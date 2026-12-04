-- Base schema: extensions, profiles, RLS, triggers.

create extension if not exists postgis with schema extensions;

create type public.user_role as enum ('seeker', 'host');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'seeker',
  display_name text check (display_name is null or char_length(display_name) between 1 and 50),
  -- Nullable: the row is created at signup, birthdate is collected in onboarding.
  -- Age only grows, so a fixed 18+ check stays valid for existing rows.
  birthdate date check (birthdate is null or birthdate <= (current_date - interval '18 years')::date),
  bio text check (bio is null or char_length(bio) <= 500),
  locale text not null default 'de' check (locale in ('de', 'en')),
  onboarding_done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Later features (discovery, matching) trust onboarding_done, so it must
  -- imply that the 18+ birthdate and a name were actually provided.
  constraint profiles_onboarding_complete
    check (not onboarding_done or (birthdate is not null and display_name is not null))
);

alter table public.profiles enable row level security;

-- Rows are created only by the signup trigger, and clients never delete rows
-- (account deletion goes through a privileged function / auth cascade).
-- Updates are limited to user-editable columns: role and onboarding_done can
-- only change through complete_onboarding(), so policies keyed on them can't
-- be gamed by flipping the value.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, birthdate, bio, locale) on public.profiles to authenticated;

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Creates the profile row when a user signs up. Runs as owner because the
-- new user has no session yet; search_path is pinned to avoid hijacking.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Privileged code lives in `private`, which the API does not expose, so a
-- security definer function is never directly reachable over REST. `public`
-- only holds thin security invoker wrappers.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Sets the role and finishes onboarding for the calling user. Runs as owner
-- because clients have no update grant on role / onboarding_done. The role is
-- locked once onboarding is done; the table check rejects the call if the
-- birthdate or display name is still missing.
create function private.complete_onboarding(p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_role is null then
    raise exception 'role is required' using errcode = '22004';
  end if;

  update public.profiles
     set role = p_role,
         onboarding_done = true
   where id = v_uid
     and not onboarding_done;

  if not found then
    raise exception 'onboarding already completed or profile missing' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function private.complete_onboarding(public.user_role) from public, anon;
grant execute on function private.complete_onboarding(public.user_role) to authenticated;

-- API entry point: /rest/v1/rpc/complete_onboarding
create function public.complete_onboarding(p_role public.user_role)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.complete_onboarding(p_role);
$$;

revoke all on function public.complete_onboarding(public.user_role) from public, anon;
grant execute on function public.complete_onboarding(public.user_role) to authenticated;
