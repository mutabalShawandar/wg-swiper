-- Write path for swipes, matches, blocks and reports. All privileged code is
-- security definer in `private` (not exposed by the API); `public` holds
-- security invoker wrappers only. Every function pins search_path = ''.

-- Serialises everything that touches one pair of users (swipe, block), so two
-- simultaneous likes can't both miss each other and a block can't race a new
-- match. Order-independent key.
create function private.lock_pair(p_a uuid, p_b uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  select pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(least(p_a, p_b)::text || ':' || greatest(p_a, p_b)::text, 0)
  );
$$;

revoke all on function private.lock_pair(uuid, uuid) from public, anon, authenticated;

-- Shared by block() and report_user(): record the block, end any match, and
-- turn the blocker's own like on the blocked user into a pass, so an unblock
-- never revives it (only a new like from the blocker can match later). The
-- blocked user's swipes are left alone: they must see no difference.
-- No grants: only the definer RPCs below call it.
create function private.apply_block(p_blocker uuid, p_blocked uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  perform private.lock_pair(p_blocker, p_blocked);

  insert into public.blocks (blocker_id, blocked_id)
  values (p_blocker, p_blocked)
  on conflict do nothing;

  update public.matches
     set unmatched_at = now()
   where user_a = least(p_blocker, p_blocked)
     and user_b = greatest(p_blocker, p_blocked)
     and unmatched_at is null;

  update public.swipes
     set direction = 'pass'
   where swiper_id = p_blocker
     and target_id = p_blocked
     and direction = 'like';
end;
$$;

revoke all on function private.apply_block(uuid, uuid) from public, anon, authenticated;

-- swipe(): see docs/api.md for the error contract.
-- Re-swipe rule: a pass can later become a like (e.g. "undo"), a like is
-- final, and any other repeat fails with 23505.
-- P0002 only for targets the caller may know are gone or off-limits:
-- unknown, not onboarded, same role, blocked BY the caller, or any match
-- (active or ended) with the caller.
-- If the TARGET blocked the caller, the swipe is recorded with the normal
-- rules (same 23505 cases) but never matches and returns (false, null), so
-- it looks exactly like "they never liked you back" and the block can't be
-- detected from the response. After an unblock nothing is restored:
-- blocking turned the blocker's like into a pass (apply_block), so the pair
-- only matches if the former blocker actively likes again.
create function private.swipe(p_target uuid, p_direction public.swipe_direction)
returns table (matched boolean, match_id uuid)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.user_role;
  v_existing public.swipe_direction;
  v_match uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_target is null or p_direction is null then
    raise exception 'target and direction are required' using errcode = '22004';
  end if;
  if p_target = v_uid then
    raise exception 'cannot swipe yourself' using errcode = '22023';
  end if;

  select p.role into v_role
    from public.profiles p
   where p.id = v_uid and p.onboarding_done;
  if v_role is null then
    raise exception 'onboarding required' using errcode = '42501';
  end if;

  perform private.lock_pair(v_uid, p_target);

  if not exists (
       select 1 from public.profiles t
        where t.id = p_target and t.onboarding_done and t.role <> v_role
     )
     or exists (
       select 1 from public.blocks b
        where b.blocker_id = v_uid and b.blocked_id = p_target
     )
     or exists (
       select 1 from public.matches m
        where m.user_a = least(v_uid, p_target) and m.user_b = greatest(v_uid, p_target)
     )
  then
    raise exception 'target not available' using errcode = 'P0002';
  end if;

  select s.direction into v_existing
    from public.swipes s
   where s.swiper_id = v_uid and s.target_id = p_target;

  if v_existing is null then
    insert into public.swipes (swiper_id, target_id, direction)
    values (v_uid, p_target, p_direction);
  elsif v_existing = 'pass' and p_direction = 'like' then
    update public.swipes
       set direction = 'like'
     where swiper_id = v_uid and target_id = p_target;
  else
    raise exception 'already swiped' using errcode = '23505';
  end if;

  if p_direction = 'like'
     and exists (
       select 1 from public.swipes s
        where s.swiper_id = p_target and s.target_id = v_uid and s.direction = 'like'
     )
     and not exists (
       select 1 from public.blocks b
        where b.blocker_id = p_target and b.blocked_id = v_uid
     )
  then
    insert into public.matches (user_a, user_b)
    values (least(v_uid, p_target), greatest(v_uid, p_target))
    returning id into v_match;
    return query select true, v_match;
  else
    return query select false, null::uuid;
  end if;
end;
$$;

revoke all on function private.swipe(uuid, public.swipe_direction) from public, anon;
grant execute on function private.swipe(uuid, public.swipe_direction) to authenticated;

create function public.swipe(p_target uuid, p_direction public.swipe_direction)
returns table (matched boolean, match_id uuid)
language sql
volatile
security invoker
set search_path = ''
as $$
  select * from private.swipe(p_target, p_direction);
$$;

revoke all on function public.swipe(uuid, public.swipe_direction) from public, anon;
grant execute on function public.swipe(uuid, public.swipe_direction) to authenticated;

-- Ends a match for both participants. Idempotent for a participant; anyone
-- else (or an unknown id) gets P0002, so match ids can't be probed. Final:
-- both swipes stay, so the pair never shows up or matches again.
create function private.unmatch(p_match uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.matches m
     where m.id = p_match and v_uid in (m.user_a, m.user_b)
  ) then
    raise exception 'match not found' using errcode = 'P0002';
  end if;

  update public.matches
     set unmatched_at = now()
   where id = p_match
     and unmatched_at is null;
end;
$$;

revoke all on function private.unmatch(uuid) from public, anon;
grant execute on function private.unmatch(uuid) to authenticated;

create function public.unmatch(p_match uuid)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.unmatch(p_match);
$$;

revoke all on function public.unmatch(uuid) from public, anon;
grant execute on function public.unmatch(uuid) to authenticated;

-- Any existing profile can be blocked (onboarded or not, any role).
-- Idempotent. Ends an active match between the two.
create function private.block(p_target uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_target is null then
    raise exception 'target is required' using errcode = '22004';
  end if;
  if p_target = v_uid then
    raise exception 'cannot block yourself' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_target) then
    raise exception 'target not available' using errcode = 'P0002';
  end if;

  perform private.apply_block(v_uid, p_target);
end;
$$;

revoke all on function private.block(uuid) from public, anon;
grant execute on function private.block(uuid) to authenticated;

create function public.block(p_target uuid)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.block(p_target);
$$;

revoke all on function public.block(uuid) from public, anon;
grant execute on function public.block(uuid) to authenticated;

-- Removes the caller's own block. Idempotent. Does not restore an ended match
-- and the old swipes stay, so the pair does not reappear in discovery.
create function private.unblock(p_target uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_target is null then
    raise exception 'target is required' using errcode = '22004';
  end if;

  delete from public.blocks
   where blocker_id = v_uid and blocked_id = p_target;
end;
$$;

revoke all on function private.unblock(uuid) from public, anon;
grant execute on function private.unblock(uuid) to authenticated;

create function public.unblock(p_target uuid)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.unblock(p_target);
$$;

revoke all on function public.unblock(uuid) from public, anon;
grant execute on function public.unblock(uuid) to authenticated;

-- Files a report and always blocks the reported user too (safety default:
-- the reporter should never have to see them again). Returns the report id.
create function private.report_user(
  p_target uuid,
  p_reason public.report_reason,
  p_details text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_target is null or p_reason is null then
    raise exception 'target and reason are required' using errcode = '22004';
  end if;
  if p_target = v_uid then
    raise exception 'cannot report yourself' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_target) then
    raise exception 'target not available' using errcode = 'P0002';
  end if;

  insert into public.reports (reporter_id, reported_id, reason, details)
  values (v_uid, p_target, p_reason, nullif(btrim(p_details), ''))
  returning id into v_id;

  perform private.apply_block(v_uid, p_target);
  return v_id;
end;
$$;

revoke all on function private.report_user(uuid, public.report_reason, text) from public, anon;
grant execute on function private.report_user(uuid, public.report_reason, text) to authenticated;

create function public.report_user(
  p_target uuid,
  p_reason public.report_reason,
  p_details text default null
)
returns uuid
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.report_user(p_target, p_reason, p_details);
$$;

revoke all on function public.report_user(uuid, public.report_reason, text) from public, anon;
grant execute on function public.report_user(uuid, public.report_reason, text) to authenticated;
