-- Discovery feed and match list. Both are security definer (they read other
-- users' rows, which RLS hides) and return only the privacy-safe card
-- fields: display name, age (never birthdate), bio, tag slugs, photo paths,
-- city/district/PLZ and a coarse distance. Never location, birthdate or email.
-- Decision record: .agents/decisions/2026-12-04-discovery-cards.md

-- Distance between two points after snapping both to a grid of about 2 km
-- (0.03 deg lon x 0.02 deg lat, roughly 2.0 x 2.2 km in Germany). A caller
-- who keeps moving their own search centre can at best find the grid cell of
-- a listing (about 4-5 km2), never its exact point, because the exact point
-- never enters the computation.
create function private.coarse_distance_m(p_a extensions.geography, p_b extensions.geography)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select extensions.st_distance(
    extensions.st_snaptogrid(p_a::extensions.geometry, 0.03, 0.02)::extensions.geography,
    extensions.st_snaptogrid(p_b::extensions.geometry, 0.03, 0.02)::extensions.geography
  );
$$;

revoke all on function private.coarse_distance_m(extensions.geography, extensions.geography) from public, anon, authenticated;

-- Whole km, rounded up, minimum 3 (the app shows 3 as "< 3 km"): points in
-- the same or a neighbouring ~2 km cell all read as "< 3 km".
create function private.distance_bucket_km(p_meters double precision)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_meters is null then null
              else greatest(3, ceil(p_meters / 1000.0))::integer end;
$$;

revoke all on function private.distance_bucket_km(double precision) from public, anon, authenticated;

-- One rule for both directions: does this listing fit this seeker's prefs?
-- Location: within the seeker's radius (coarse distance) when the seeker set
-- a search centre, otherwise same city (case-insensitive). Budget is checked
-- against the warm rent. The listing must be available inside the seeker's
-- move-in window and not already expired. stay_months is not used yet.
create function private.listing_fits_prefs(l public.listings, sp public.seeker_prefs)
returns boolean
language sql
stable
set search_path = ''
as $$
  select l.is_active
     and (l.available_until is null
          or l.available_until > greatest(coalesce(sp.move_in_from, current_date), current_date))
     and (sp.move_in_to is null or l.available_from <= sp.move_in_to)
     and l.rent_warm between sp.budget_min and sp.budget_max
     and (cardinality(sp.preferred_wg_types) = 0 or l.wg_type = any (sp.preferred_wg_types))
     and case
           when sp.location is not null
             then private.coarse_distance_m(sp.location, l.location) <= sp.radius_km * 1000
           else lower(btrim(l.city)) = lower(btrim(sp.city))
         end;
$$;

revoke all on function private.listing_fits_prefs(public.listings, public.seeker_prefs) from public, anon, authenticated;

-- True when `p_other` must never be shown to `p_me`: already swiped by me,
-- blocked in either direction, or any match (active or ended) between us.
create function private.is_hidden_pair(p_me uuid, p_other uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.swipes s where s.swiper_id = p_me and s.target_id = p_other)
      or exists (select 1 from public.blocks b
                  where (b.blocker_id = p_me and b.blocked_id = p_other)
                     or (b.blocker_id = p_other and b.blocked_id = p_me))
      or exists (select 1 from public.matches m
                  where m.user_a = least(p_me, p_other) and m.user_b = greatest(p_me, p_other));
$$;

revoke all on function private.is_hidden_pair(uuid, uuid) from public, anon, authenticated;

-- Age in whole years; birthdate itself never leaves the database.
create function private.age_years(p_birthdate date)
returns integer
language sql
stable
set search_path = ''
as $$
  select extract(year from age(current_date, p_birthdate))::integer;
$$;

revoke all on function private.age_years(date) from public, anon, authenticated;

-- One card per person (swipes target profiles). Seekers get host cards with
-- up to 5 fitting active listings each; hosts get seeker cards. Ordered by
-- distance bucket (unknown last), then profile id; `cursor` of the last row
-- is passed back as p_cursor for the next page. p_limit is clamped to 1..50
-- (default 20).
create function private.get_discovery_feed(p_limit integer, p_cursor text)
returns table (
  profile_id uuid,
  role public.user_role,
  display_name text,
  age integer,
  bio text,
  tag_slugs text[],
  photo_paths text[],
  city text,
  district text,
  plz text,
  distance_km integer,
  listings jsonb,
  budget_min integer,
  budget_max integer,
  move_in_from date,
  move_in_to date,
  cursor text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_role public.user_role;
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_cur_sort integer;
  v_cur_id uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select p.role into v_role
    from public.profiles p
   where p.id = v_uid and p.onboarding_done;
  if v_role is null then
    raise exception 'onboarding required' using errcode = '42501';
  end if;

  if p_cursor is not null then
    if p_cursor !~ '^[0-9]{1,6}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'invalid cursor' using errcode = '22023';
    end if;
    v_cur_sort := split_part(p_cursor, ':', 1)::integer;
    v_cur_id := split_part(p_cursor, ':', 2)::uuid;
  end if;

  if v_role = 'seeker' then
    return query
    with fitting as (
      -- Without saved prefs a seeker sees every active, unexpired listing
      -- (no distance, since there is no search centre).
      select l.id, l.host_id, l.city, l.district, l.plz, l.rent_cold, l.rent_warm, l.room_size,
             l.furnished, l.available_from, l.available_until, l.wg_size, l.wg_type, l.anmeldung,
             l.description, l.created_at,
             private.distance_bucket_km(
               case when me.location is not null then private.coarse_distance_m(me.location, l.location) end
             ) as dist_km
        from public.listings l
        join public.profiles h on h.id = l.host_id and h.role = 'host' and h.onboarding_done
        left join public.seeker_prefs me on me.profile_id = v_uid
       where l.is_active
         and (l.available_until is null or l.available_until > current_date)
         and (me.profile_id is null or private.listing_fits_prefs(l, me))
         and not private.is_hidden_pair(v_uid, l.host_id)
    ),
    hosts as (
      select f.host_id, coalesce(min(f.dist_km), 999999) as sort_key
        from fitting f
       group by f.host_id
    ),
    page as (
      select h.host_id, h.sort_key
        from hosts h
       where v_cur_id is null or (h.sort_key, h.host_id) > (v_cur_sort, v_cur_id)
       order by h.sort_key, h.host_id
       limit v_limit
    )
    select p.id,
           p.role,
           p.display_name,
           private.age_years(p.birthdate),
           p.bio,
           array(select t.tag_slug from public.profile_tags t where t.profile_id = p.id order by t.tag_slug),
           array(select ph.path from public.profile_photos ph where ph.profile_id = p.id order by ph.position),
           first_l.city,
           first_l.district,
           first_l.plz,
           nullif(pg.sort_key, 999999),
           ls.items,
           null::integer,
           null::integer,
           null::date,
           null::date,
           pg.sort_key::text || ':' || p.id::text
      from page pg
      join public.profiles p on p.id = pg.host_id
      cross join lateral (
        select jsonb_agg(jsonb_build_object(
                 'id', x.id,
                 'city', x.city,
                 'district', x.district,
                 'plz', x.plz,
                 'rent_cold', x.rent_cold,
                 'rent_warm', x.rent_warm,
                 'room_size', x.room_size,
                 'furnished', x.furnished,
                 'available_from', x.available_from,
                 'available_until', x.available_until,
                 'wg_size', x.wg_size,
                 'wg_type', x.wg_type,
                 'anmeldung', x.anmeldung,
                 'description', x.description,
                 'distance_km', x.dist_km,
                 'photo_paths', array(select lp.path from public.listing_photos lp
                                       where lp.listing_id = x.id order by lp.position)
               ) order by x.rn) as items
          from (
            select f.*, row_number() over (order by f.dist_km nulls last, f.created_at desc, f.id) as rn
              from fitting f
             where f.host_id = pg.host_id
          ) x
         where x.rn <= 5
      ) ls
      cross join lateral (
        select f.city, f.district, f.plz
          from fitting f
         where f.host_id = pg.host_id
         order by f.dist_km nulls last, f.created_at desc, f.id
         limit 1
      ) first_l
     order by pg.sort_key, pg.host_id;

  else
    -- Hosts see seekers who saved prefs that fit at least one of the host's
    -- active listings. A host without an active listing sees nobody.
    return query
    with fit as (
      select sp.profile_id as seeker_id,
             min(private.distance_bucket_km(
               case when sp.location is not null then private.coarse_distance_m(sp.location, l.location) end
             )) as dist_km
        from public.listings l
        join public.seeker_prefs sp on private.listing_fits_prefs(l, sp)
        join public.profiles s on s.id = sp.profile_id and s.role = 'seeker' and s.onboarding_done
       where l.host_id = v_uid
         and l.is_active
         and (l.available_until is null or l.available_until > current_date)
         and not private.is_hidden_pair(v_uid, sp.profile_id)
       group by sp.profile_id
    ),
    page as (
      select f.seeker_id, coalesce(f.dist_km, 999999) as sort_key
        from fit f
       where v_cur_id is null or (coalesce(f.dist_km, 999999), f.seeker_id) > (v_cur_sort, v_cur_id)
       order by 2, 1
       limit v_limit
    )
    select p.id,
           p.role,
           p.display_name,
           private.age_years(p.birthdate),
           p.bio,
           array(select t.tag_slug from public.profile_tags t where t.profile_id = p.id order by t.tag_slug),
           array(select ph.path from public.profile_photos ph where ph.profile_id = p.id order by ph.position),
           sp.city,
           null::text,
           null::text,
           nullif(pg.sort_key, 999999),
           null::jsonb,
           sp.budget_min,
           sp.budget_max,
           sp.move_in_from,
           sp.move_in_to,
           pg.sort_key::text || ':' || p.id::text
      from page pg
      join public.profiles p on p.id = pg.seeker_id
      join public.seeker_prefs sp on sp.profile_id = p.id
     order by pg.sort_key, pg.seeker_id;
  end if;
end;
$$;

revoke all on function private.get_discovery_feed(integer, text) from public, anon;
grant execute on function private.get_discovery_feed(integer, text) to authenticated;

create function public.get_discovery_feed(p_limit integer default 20, p_cursor text default null)
returns table (
  profile_id uuid,
  role public.user_role,
  display_name text,
  age integer,
  bio text,
  tag_slugs text[],
  photo_paths text[],
  city text,
  district text,
  plz text,
  distance_km integer,
  listings jsonb,
  budget_min integer,
  budget_max integer,
  move_in_from date,
  move_in_to date,
  cursor text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.get_discovery_feed(p_limit, p_cursor);
$$;

revoke all on function public.get_discovery_feed(integer, text) from public, anon;
grant execute on function public.get_discovery_feed(integer, text) to authenticated;

-- The caller's active matches with the other person's card (same privacy
-- rules as the feed, no location or distance). Newest first.
create function private.get_matches()
returns table (
  match_id uuid,
  matched_at timestamptz,
  profile_id uuid,
  role public.user_role,
  display_name text,
  age integer,
  bio text,
  tag_slugs text[],
  photo_paths text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  return query
  select m.id,
         m.created_at,
         p.id,
         p.role,
         p.display_name,
         private.age_years(p.birthdate),
         p.bio,
         array(select t.tag_slug from public.profile_tags t where t.profile_id = p.id order by t.tag_slug),
         array(select ph.path from public.profile_photos ph where ph.profile_id = p.id order by ph.position)
    from public.matches m
    join public.profiles p
      on p.id = case when m.user_a = v_uid then m.user_b else m.user_a end
   where v_uid in (m.user_a, m.user_b)
     and m.unmatched_at is null
   order by m.created_at desc, m.id;
end;
$$;

revoke all on function private.get_matches() from public, anon;
grant execute on function private.get_matches() to authenticated;

create function public.get_matches()
returns table (
  match_id uuid,
  matched_at timestamptz,
  profile_id uuid,
  role public.user_role,
  display_name text,
  age integer,
  bio text,
  tag_slugs text[],
  photo_paths text[]
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.get_matches();
$$;

revoke all on function public.get_matches() from public, anon;
grant execute on function public.get_matches() to authenticated;
