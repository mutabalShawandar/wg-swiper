-- Shared building blocks for seeker_prefs and listings.

create type public.wg_type as enum (
  'zweck_wg',          -- Zweck-WG: practical, little shared life
  'studenten_wg',      -- Studenten-WG
  'berufstaetigen_wg', -- Berufstätigen-WG
  'azubi_wg',          -- Azubi-WG
  'gemischte_wg'       -- mixed students and professionals
);

-- True when the caller finished onboarding with the given role. The role is
-- locked by complete_onboarding(), so policies can trust it. Security definer
-- so policies don't depend on the profiles RLS of the caller; it only ever
-- reads the caller's own row and returns a boolean.
create function private.is_onboarded_as(p_role public.user_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.profiles p
     where p.id = (select auth.uid())
       and p.role = p_role
       and p.onboarding_done
  );
$$;

revoke all on function private.is_onboarded_as(public.user_role) from public, anon;
grant execute on function private.is_onboarded_as(public.user_role) to authenticated;
