-- Issue #6: lock profiles.birthdate once onboarding is done, and drop the
-- default PUBLIC execute on the set_updated_at() trigger function.

-- The column grant on birthdate stays, because onboarding needs it. A trigger
-- (rather than a policy) does the lock: RLS cannot compare old and new values.
-- Trigger functions are not checked for EXECUTE when they fire, so the
-- function lives in the non-exposed `private` schema with no grants at all.
create function private.lock_birthdate_after_onboarding()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.onboarding_done and new.birthdate is distinct from old.birthdate then
    raise exception 'birthdate is locked after onboarding' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.lock_birthdate_after_onboarding() from public, anon, authenticated;

create trigger profiles_lock_birthdate
  before update of birthdate on public.profiles
  for each row execute function private.lock_birthdate_after_onboarding();

-- Trigger-only function; nobody needs to call it directly.
revoke all on function public.set_updated_at() from public, anon, authenticated;
