-- Reorder photos in one statement. Clients may only update `position`, and
-- with all slots used there is no free position to move a photo through, so
-- the swap has to happen in one UPDATE (the unique key is deferrable and
-- checked at statement end). Security invoker: RLS and column grants of the
-- caller apply, nothing here is privileged.

create function public.reorder_profile_photos(p_photo_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- The list must be exactly the caller's photos, each once.
  if p_photo_ids is null
     or array_position(p_photo_ids, null) is not null
     or cardinality(p_photo_ids) <> (select count(distinct x) from unnest(p_photo_ids) x)
     or cardinality(p_photo_ids) <> (select count(*) from public.profile_photos where profile_id = v_uid)
     or exists (
       select 1 from unnest(p_photo_ids) x
        where not exists (select 1 from public.profile_photos p where p.id = x and p.profile_id = v_uid)
     )
  then
    raise exception 'photo ids must list each of your photos exactly once' using errcode = '22023';
  end if;

  update public.profile_photos p
     set position = array_position(p_photo_ids, p.id) - 1
   where p.profile_id = v_uid;
end;
$$;

revoke all on function public.reorder_profile_photos(uuid[]) from public, anon;
grant execute on function public.reorder_profile_photos(uuid[]) to authenticated;

create function public.reorder_listing_photos(p_listing_id uuid, p_photo_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- RLS hides other hosts' listings and photos, so for a foreign listing the
  -- count is 0 and any non-empty list is rejected.
  if p_listing_id is null
     or p_photo_ids is null
     or cardinality(p_photo_ids) = 0
     or array_position(p_photo_ids, null) is not null
     or cardinality(p_photo_ids) <> (select count(distinct x) from unnest(p_photo_ids) x)
     or cardinality(p_photo_ids) <> (select count(*) from public.listing_photos where listing_id = p_listing_id)
     or exists (
       select 1 from unnest(p_photo_ids) x
        where not exists (select 1 from public.listing_photos p where p.id = x and p.listing_id = p_listing_id)
     )
  then
    raise exception 'photo ids must list each photo of the listing exactly once' using errcode = '22023';
  end if;

  update public.listing_photos p
     set position = array_position(p_photo_ids, p.id) - 1
   where p.listing_id = p_listing_id;
end;
$$;

revoke all on function public.reorder_listing_photos(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_listing_photos(uuid, uuid[]) to authenticated;
