-- Weighted compatibility score for the Discover feed (#66). Until now
-- `get_discovery_feed()` only hard-filtered candidates (`private.listing_fits_prefs`)
-- and fell back to an incidental ordering (nearest listing first, ties by id).
-- Two listings that both pass the filter were otherwise indistinguishable.
-- This adds a real score that re-ranks the already-eligible set; it never
-- changes which rows pass `private.listing_fits_prefs` -- filtering and
-- scoring stay two separate concerns, same as the research recorded in
-- .agents/decisions/2026-12-08-matching-score-no-external-library.md.
--
-- Score is 0..100, the weighted sum of five 0..1 factors (weights sum to 100):
--   30  shared lifestyle tags (profile_tags overlap between seeker and host,
--       capped at 4 shared tags for full credit)
--   25  budget margin (how comfortably rent_warm sits under budget_max,
--       relative to the seeker's whole budget_min..budget_max band)
--   20  wg_type match quality (exact match to preferred_wg_types > seeker had
--       no preference > a type outside their preference, which the filter
--       already excludes but this must not crash on)
--   15  distance (coarse distance when the seeker has a search point; a
--       neutral 0.5 when they don't, so a seeker without a point is never
--       scored at zero -- null-safe, ties into #65)
--   10  move-in date overlap (how close `listings.available_from` is to
--       `seeker_prefs.move_in_from`; neutral 0.5 when either side has no date)
-- Weights are tunable; they are not a product promise, just documented here
-- and in docs/api.md so a future change is deliberate, not accidental.
create function private.compatibility_score(p_seeker_profile_id uuid, p_listing_id uuid)
returns numeric
language sql
stable
set search_path = ''
as $$
  select round((
           coalesce(s.tag_score, 0) * 30
         + coalesce(s.budget_score, 0.5) * 25
         + coalesce(s.wg_type_score, 0.6) * 20
         + coalesce(s.distance_score, 0.5) * 15
         + coalesce(s.move_in_score, 0.5) * 10
         )::numeric, 4)
    from (
      select
        least(
          (select count(*) from public.profile_tags st
             join public.profile_tags ht
               on ht.tag_slug = st.tag_slug and ht.profile_id = l.host_id
            where st.profile_id = p_seeker_profile_id)::numeric / 4.0,
          1.0
        ) as tag_score,
        case
          when sp.profile_id is null or cardinality(sp.preferred_wg_types) = 0 then 0.6
          when l.wg_type = any (sp.preferred_wg_types) then 1.0
          else 0.2
        end as wg_type_score,
        case
          when sp.profile_id is null then 0.5
          when sp.budget_max <= sp.budget_min then
            case when l.rent_warm <= sp.budget_max then 1.0 else 0.0 end
          else greatest(0.0, least(1.0,
            (sp.budget_max - l.rent_warm)::numeric / (sp.budget_max - sp.budget_min)
          ))
        end as budget_score,
        case
          when sp.location is null or l.location is null then 0.5
          else greatest(0.0, 1.0 -
            least(private.coarse_distance_m(sp.location, l.location), 30000.0) / 30000.0)
        end as distance_score,
        case
          when sp.move_in_from is null or l.available_from is null then 0.5
          else greatest(0.0, 1.0 -
            least(abs(l.available_from - sp.move_in_from), 60)::numeric / 60.0)
        end as move_in_score
      from public.listings l
      left join public.seeker_prefs sp on sp.profile_id = p_seeker_profile_id
     where l.id = p_listing_id
    ) s;
$$;

comment on function private.compatibility_score(uuid, uuid) is
  'Weighted 0..100 fit score of a listing for a seeker; re-ranks Discover, never filters. Weights documented in docs/api.md.';

-- Internal helper, same policy as the other private.* scoring/filter helpers:
-- not directly callable by any client role, only used inside security
-- definer RPCs below.
revoke all on function private.compatibility_score(uuid, uuid) from public, anon, authenticated;

-- Re-ranked Discover feed: same eligibility rules as before (private.listing_fits_prefs,
-- is_hidden_pair, onboarding, active/unexpired), but the already-eligible set is now
-- ordered by private.compatibility_score() descending instead of by distance alone.
-- The keyset cursor keeps its "<int>:<uuid>" shape: the sort key is the score inverted
-- and scaled to a non-negative integer (round((100 - score) * 1000)), so ascending
-- cursor comparisons still mean "best score first" without changing the cursor's
-- validation regex or format.
create or replace function private.get_discovery_feed(p_limit integer, p_cursor text)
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
      -- (no distance, since there is no search centre; the score falls back
      -- to its null-safe neutral values for the distance/budget/wg_type/move-in
      -- factors it can't compute without seeker_prefs).
      select l.id, l.host_id, l.city, l.district, l.plz, l.rent_cold, l.rent_warm, l.room_size,
             l.furnished, l.available_from, l.available_until, l.wg_size, l.wg_type, l.anmeldung,
             l.description, l.created_at,
             private.distance_bucket_km(
               case when me.location is not null then private.coarse_distance_m(me.location, l.location) end
             ) as dist_km,
             private.compatibility_score(v_uid, l.id) as score
        from public.listings l
        join public.profiles h on h.id = l.host_id and h.role = 'host' and h.onboarding_done
        left join public.seeker_prefs me on me.profile_id = v_uid
       where l.is_active
         and (l.available_until is null or l.available_until > current_date)
         and (me.profile_id is null or private.listing_fits_prefs(l, me))
         and not private.is_hidden_pair(v_uid, l.host_id)
    ),
    -- Per host: the single best-scoring fitting listing drives both the sort
    -- key and the distance/city/district/plz shown on the card header, so the
    -- header always describes the same listing that sorts first in `listings`.
    best as (
      select distinct on (f.host_id)
             f.host_id, f.score, f.dist_km,
             round((100 - f.score) * 1000)::integer as sort_key
        from fitting f
       order by f.host_id, f.score desc, f.created_at desc, f.id
    ),
    page as (
      select b.host_id, b.sort_key, b.dist_km
        from best b
       where v_cur_id is null or (b.sort_key, b.host_id) > (v_cur_sort, v_cur_id)
       order by b.sort_key, b.host_id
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
           pg.dist_km,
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
            select f.*, row_number() over (order by f.score desc, f.created_at desc, f.id) as rn
              from fitting f
             where f.host_id = pg.host_id
          ) x
         where x.rn <= 5
      ) ls
      cross join lateral (
        select f.city, f.district, f.plz
          from fitting f
         where f.host_id = pg.host_id
         order by f.score desc, f.created_at desc, f.id
         limit 1
      ) first_l
     order by pg.sort_key, pg.host_id;

  else
    -- Hosts see seekers who saved prefs that fit at least one of the host's
    -- active listings. A host without an active listing sees nobody. The
    -- seeker's distance/sort key is taken from whichever of the host's
    -- listings scores best against that seeker's prefs.
    return query
    with fit as (
      select sp.profile_id as seeker_id,
             l.id as listing_id,
             private.compatibility_score(sp.profile_id, l.id) as score,
             private.distance_bucket_km(
               case when sp.location is not null then private.coarse_distance_m(sp.location, l.location) end
             ) as dist_km
        from public.listings l
        join public.seeker_prefs sp on private.listing_fits_prefs(l, sp)
        join public.profiles s on s.id = sp.profile_id and s.role = 'seeker' and s.onboarding_done
       where l.host_id = v_uid
         and l.is_active
         and (l.available_until is null or l.available_until > current_date)
         and not private.is_hidden_pair(v_uid, sp.profile_id)
    ),
    -- distinct on picks one listing per seeker (the best-scoring one, ties
    -- broken by distance then listing id) purely to drive the sort key and
    -- displayed distance; it is not shown to the host as a listing itself.
    best as (
      select distinct on (f.seeker_id)
             f.seeker_id, f.score, f.dist_km,
             round((100 - f.score) * 1000)::integer as sort_key
        from fit f
       order by f.seeker_id, f.score desc, f.dist_km nulls last, f.listing_id
    ),
    page as (
      select b.seeker_id, b.sort_key, b.dist_km
        from best b
       where v_cur_id is null or (b.sort_key, b.seeker_id) > (v_cur_sort, v_cur_id)
       order by b.sort_key, b.seeker_id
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
           pg.dist_km,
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
