begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

-- Schema / privileges
select ok(not has_function_privilege('anon', 'public.get_discovery_feed(integer, text)', 'execute'), 'anon cannot execute get_discovery_feed');
select ok(not has_function_privilege('anon', 'private.get_discovery_feed(integer, text)', 'execute'), 'anon cannot execute private.get_discovery_feed');
select ok((select not prosecdef from pg_proc where oid = 'public.get_discovery_feed(integer, text)'::regprocedure), 'exposed get_discovery_feed is security invoker');
select is((select array_agg(p.proname::text order by p.proname) from pg_proc p
            where p.pronamespace = 'private'::regnamespace
              and p.proname in ('coarse_distance_m', 'distance_bucket_km', 'listing_fits_prefs', 'is_hidden_pair', 'age_years', 'apply_block', 'lock_pair')
              and has_function_privilege('authenticated', p.oid, 'execute')),
  null, 'internal helpers are not executable by authenticated');
select is((select array_agg(a order by a) from unnest((select proargnames from pg_proc where oid = 'public.get_discovery_feed(integer, text)'::regprocedure)) a
            where a in ('birthdate', 'location', 'email', 'lat', 'lon', 'lng', 'latitude', 'longitude')),
  null, 'feed has no birthdate/location/email/coordinate columns');

-- Coarse distance: moving a point inside its ~1 km grid cell changes nothing
select is(private.coarse_distance_m('SRID=4326;POINT(13.40 52.52)', 'SRID=4326;POINT(13.4100 52.5200)'),
          private.coarse_distance_m('SRID=4326;POINT(13.40 52.52)', 'SRID=4326;POINT(13.4140 52.5230)'),
          'distance does not change within a ~2 km grid cell (no fine triangulation)');
select is(private.distance_bucket_km(0), 3, 'distance bucket minimum is 3 km');
select is(private.distance_bucket_km(3001), 4, 'distance rounded up to whole km');

-- Seekers: a1 (Berlin centre, radius 10, budget 300-700, move-in Jan-Mar 2027),
-- a2 (Munich, no point), a3 (no prefs), a4 (not onboarded).
-- Hosts: b1 two fitting listings; b2 Munich; b3 over budget; b4 too late;
-- b5 inactive listing; b6 fits ~3 km; b7 blocked a1; b8 blocked by a1;
-- b9 not onboarded; ba matched with a1.
insert into auth.users (id, instance_id, aud, role, email)
select ('00000000-0000-0000-0000-0000000000' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.test'
  from unnest(array['a1','a2','a3','a4','b1','b2','b3','b4','b5','b6','b7','b8','b9','ba']) x;
update public.profiles set display_name = 'Seeker ' || right(id::text, 2), birthdate = '1999-07-15', role = 'seeker', onboarding_done = true, bio = 'hi'
 where right(id::text, 2) in ('a1', 'a2', 'a3');
update public.profiles set display_name = 'Host ' || right(id::text, 2), birthdate = '1990-05-17', role = 'host', onboarding_done = true, bio = 'flat'
 where right(id::text, 2) in ('b1','b2','b3','b4','b5','b6','b7','b8','ba');
update public.profiles set display_name = 'Host b9', birthdate = '1990-05-17', role = 'host'
 where right(id::text, 2) = 'b9';

insert into public.seeker_prefs (profile_id, city, location, radius_km, budget_min, budget_max, move_in_from, move_in_to) values
  ('00000000-0000-0000-0000-0000000000a1', 'Berlin', 'SRID=4326;POINT(13.40 52.52)', 10, 300, 700, '2027-01-01', '2027-03-01');
insert into public.seeker_prefs (profile_id, city, budget_max) values
  ('00000000-0000-0000-0000-0000000000a2', 'München', 900);

insert into public.listings (id, host_id, city, district, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type, is_active) values
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'Berlin', 'Mitte', '10115', 'SRID=4326;POINT(13.41 52.52)', 500, 600, 15, '2027-02-01', 3, 'studenten_wg', true),
  ('10000000-0000-0000-0000-0000000001b1', '00000000-0000-0000-0000-0000000000b1', 'Berlin', 'Friedrichshain', '10243', 'SRID=4326;POINT(13.50 52.52)', 550, 650, 18, '2027-02-01', 4, 'studenten_wg', true),
  ('10000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2', 'München', null, '80331', 'SRID=4326;POINT(11.57 48.14)', 600, 800, 15, '2027-02-01', 3, 'zweck_wg', true),
  ('10000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000b3', 'Berlin', null, '10115', 'SRID=4326;POINT(13.41 52.52)', 800, 900, 15, '2027-02-01', 3, 'zweck_wg', true),
  ('10000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000b4', 'Berlin', null, '10115', 'SRID=4326;POINT(13.41 52.52)', 400, 500, 15, '2027-06-01', 3, 'zweck_wg', true),
  ('10000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000b5', 'Berlin', null, '10115', 'SRID=4326;POINT(13.41 52.52)', 400, 500, 15, '2027-02-01', 3, 'zweck_wg', false),
  ('10000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000b6', 'Berlin', 'Prenzlauer Berg', '10405', 'SRID=4326;POINT(13.44 52.52)', 400, 500, 15, '2027-02-01', 3, 'zweck_wg', true),
  ('10000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000b7', 'Berlin', null, '10115', 'SRID=4326;POINT(13.41 52.52)', 400, 500, 15, '2027-02-01', 3, 'zweck_wg', true),
  ('10000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000b8', 'Berlin', null, '10115', 'SRID=4326;POINT(13.41 52.52)', 400, 500, 15, '2027-02-01', 3, 'zweck_wg', true),
  ('10000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000b9', 'Berlin', null, '10115', 'SRID=4326;POINT(13.41 52.52)', 400, 500, 15, '2027-02-01', 3, 'zweck_wg', true),
  ('10000000-0000-0000-0000-0000000000ba', '00000000-0000-0000-0000-0000000000ba', 'Berlin', null, '10115', 'SRID=4326;POINT(13.41 52.52)', 400, 500, 15, '2027-02-01', 3, 'zweck_wg', true);

insert into public.profile_tags (profile_id, tag_slug) values
  ('00000000-0000-0000-0000-0000000000b1', 'quiet'), ('00000000-0000-0000-0000-0000000000b1', 'cooking_together');
insert into public.profile_photos (profile_id, path, position) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1/second.jpg', 1),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1/main.jpg', 0);
insert into public.listing_photos (listing_id, path, position) values
  ('10000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000b1/room.jpg', 0);

insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b8');
insert into public.swipes (swiper_id, target_id, direction) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ba', 'like'),
  ('00000000-0000-0000-0000-0000000000ba', '00000000-0000-0000-0000-0000000000a1', 'like');
insert into public.matches (user_a, user_b) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ba');
-- A swipe ON a1 (b6 passed a1) must not hide b6 from a1.
insert into public.swipes (swiper_id, target_id, direction) values
  ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000a1', 'pass');

set local role authenticated;

-- Seeker a1
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
-- b6 (rent_warm 500, well under a1's budget_max 700) now outranks b1 (nearest
-- listing rent_warm 600, a tighter budget margin) despite equal distance:
-- compatibility_score weighs budget margin, so distance ties no longer fall
-- back to id order alone. See compatibility_score.test.sql for the scoring
-- unit tests behind this.
select results_eq($$select right(profile_id::text, 2), distance_km from public.get_discovery_feed()$$,
  $$values ('b6'::text, 3), ('b1'::text, 3)$$,
  'seeker feed: fitting hosts only, best compatibility score first (budget margin breaks the distance tie); excludes far, over budget, too late, inactive, blocked both ways, not onboarded, matched');
select is((select role from public.get_discovery_feed() limit 1), 'host'::public.user_role, 'seeker sees host cards');
select results_eq($$select display_name, age, bio, tag_slugs, photo_paths, city, district, plz from public.get_discovery_feed() limit 1$$,
  $$values ('Host b6'::text, extract(year from age(current_date, date '1990-05-17'))::int, 'flat'::text,
            array[]::text[], array[]::text[],
            'Berlin'::text, 'Prenzlauer Berg'::text, '10405'::text)$$,
  'host card: name, computed age, bio, tags, ordered photos, city/district/PLZ of the top-scoring listing');
select is((select jsonb_array_length(listings) from public.get_discovery_feed() where right(profile_id::text, 2) = 'b1'), 2, 'host card lists all fitting listings');
select results_eq($$select l->>'id', (l->>'distance_km')::int, l->'photo_paths', (l->>'rent_warm')::int
                     from public.get_discovery_feed() f, jsonb_array_elements(f.listings) l where right(f.profile_id::text, 2) = 'b1'$$,
  $$values ('10000000-0000-0000-0000-0000000000b1'::text, 3, '["10000000-0000-0000-0000-0000000000b1/room.jpg"]'::jsonb, 600),
           ('10000000-0000-0000-0000-0000000001b1'::text, 7, '[]'::jsonb, 650)$$,
  'listing entries: id, coarse distance, photos, rent; nearest first');
select is((select count(*)::int from public.get_discovery_feed() f, jsonb_array_elements(f.listings) l
            where l ? 'location' or l ? 'host_id' or l ? 'lat' or l ? 'lng'), 0, 'listing entries carry no location or host id');
select is((select count(*)::int from public.get_discovery_feed() f
            where f::text ilike '%1990-05-17%' or f::text ilike '%POINT%' or f::text ilike '%example.test%'
               or f::text like '%13.41%' or f::text like '%52.52%'), 0, 'no birthdate, coordinates or email anywhere in the result');
select ok((select bool_and(budget_min is null and budget_max is null and move_in_from is null) from public.get_discovery_feed()), 'seeker-only fields are null on host cards');

-- Pagination
select results_eq($$select right(profile_id::text, 2) from public.get_discovery_feed(1)$$, $$values ('b6'::text)$$, 'limit 1 returns first card');
select results_eq($$select right(profile_id::text, 2) from public.get_discovery_feed(1, (select cursor from public.get_discovery_feed(1)))$$,
  $$values ('b1'::text)$$, 'cursor returns the next card');
select is((select count(*)::int from public.get_discovery_feed(5, (select cursor from public.get_discovery_feed(1, (select cursor from public.get_discovery_feed(1)))))),
  0, 'last page is empty');
select is((select count(*)::int from public.get_discovery_feed(0)), 1, 'p_limit below 1 is clamped to 1');
select is((select count(*)::int from public.get_discovery_feed(null)), 2, 'null p_limit uses the default');
select throws_ok($$select * from public.get_discovery_feed(10, 'garbage')$$, '22023', null, 'invalid cursor rejected');
select throws_ok($$select * from public.get_discovery_feed(10, '1:1; drop table x')$$, '22023', null, 'malformed cursor rejected');

-- Swiped hosts disappear
select lives_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000b6', 'pass')$$, 'a1 passes b6');
select results_eq($$select right(profile_id::text, 2) from public.get_discovery_feed()$$, $$values ('b1'::text)$$, 'swiped host excluded');

-- Seeker a3 without prefs: every onboarded host with an active, unexpired listing, no distance
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
select results_eq($$select right(profile_id::text, 2) from public.get_discovery_feed() order by 1$$,
  $$values ('b1'::text), ('b2'), ('b3'), ('b4'), ('b6'), ('b7'), ('b8'), ('ba')$$, 'seeker without prefs sees all active hosts (not inactive, not non-onboarded)');
select ok((select bool_and(distance_km is null) from public.get_discovery_feed()), 'no distance without a search centre');

-- Seeker a2 (Munich, no point): city match only
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select results_eq($$select right(profile_id::text, 2), distance_km from public.get_discovery_feed()$$,
  $$values ('b2'::text, null::int)$$, 'seeker without a point matches by city');

-- Not onboarded caller
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}', true);
select throws_ok($$select * from public.get_discovery_feed()$$, '42501', null, 'non-onboarded user has no feed');

-- Host b1: sees a1 (fits, within radius); not a2 (Munich), not a3 (no prefs)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select results_eq($$select right(profile_id::text, 2), role, city, distance_km, budget_min, budget_max, move_in_from, move_in_to, listings, district, plz
                     from public.get_discovery_feed()$$,
  $$values ('a1'::text, 'seeker'::public.user_role, 'Berlin'::text, 3, 300, 700, date '2027-01-01', date '2027-03-01', null::jsonb, null::text, null::text)$$,
  'host feed: fitting seekers with search city, budget, move-in, coarse distance; no listings');
select is((select count(*)::int from public.get_discovery_feed() f
            where f::text ilike '%1999-07-15%' or f::text ilike '%POINT%' or f::text like '%13.4%' or f::text ilike '%example.test%'),
  0, 'host feed leaks no birthdate, coordinates or email');
select results_eq($$select age from public.get_discovery_feed()$$, $$values (extract(year from age(current_date, date '1999-07-15'))::int)$$, 'seeker age computed');
select lives_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$, 'b1 likes a1');
select is((select count(*)::int from public.get_discovery_feed()), 0, 'host feed excludes swiped seekers');

-- Host b2 (Munich listing) sees a2 by city, without distance
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select results_eq($$select right(profile_id::text, 2), distance_km from public.get_discovery_feed()$$,
  $$values ('a2'::text, null::int)$$, 'host sees seeker matched by city');

-- Host b5 (only an inactive listing) sees nobody
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b5","role":"authenticated"}', true);
select is((select count(*)::int from public.get_discovery_feed()), 0, 'host without an active listing sees nobody');

-- Host b7 blocked a1, b8 is blocked by a1: neither sees a1
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b7","role":"authenticated"}', true);
select is((select count(*)::int from public.get_discovery_feed()), 0, 'blocker does not see the blocked seeker');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}', true);
select is((select count(*)::int from public.get_discovery_feed()), 0, 'blocked host does not see the blocker');
-- Host ba is matched with a1
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ba","role":"authenticated"}', true);
select is((select count(*)::int from public.get_discovery_feed()), 0, 'matched seeker excluded from host feed');

-- Prefs filters: wg type
reset role;
insert into public.seeker_prefs (profile_id, city, budget_max, preferred_wg_types)
  values ('00000000-0000-0000-0000-0000000000a3', 'Berlin', 2000, '{studenten_wg}');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
select results_eq($$select right(profile_id::text, 2) from public.get_discovery_feed()$$, $$values ('b1'::text)$$, 'preferred wg types filter listings');

-- Expired listing and limit cap: add 55 fitting hosts
reset role;
update public.seeker_prefs set preferred_wg_types = '{}' where profile_id = '00000000-0000-0000-0000-0000000000a3';
update public.listings set available_from = '2020-01-01', available_until = '2020-06-01' where id = '10000000-0000-0000-0000-0000000000b6';
insert into auth.users (id, instance_id, aud, role, email)
select ('00000000-0000-0000-0000-000000001' || lpad(g::text, 3, '0'))::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bulk' || g || '@example.test'
  from generate_series(1, 55) g;
update public.profiles set display_name = 'Bulk', birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where id::text like '00000000-0000-0000-0000-000000001%';
insert into public.listings (host_id, city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
select id, 'Berlin', '10115', 'SRID=4326;POINT(13.41 52.52)', 400, 500, 15, '2027-02-01', 3, 'zweck_wg'
  from public.profiles where id::text like '00000000-0000-0000-0000-000000001%';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
select is((select count(*)::int from public.get_discovery_feed(1000)), 50, 'p_limit is capped at 50');
select is((select count(*)::int from public.get_discovery_feed()), 20, 'default page size is 20');
select is((select count(*)::int from public.get_discovery_feed(50) where right(profile_id::text, 2) = 'b6'), 0, 'expired listing hidden');

-- Walking all pages returns every card exactly once (stable keyset)
create temp table t_pages (n int, profile_id uuid, cursor text) on commit drop;
do $$
declare
  v_cur text;
  v_n int := 0;
begin
  loop
    v_n := v_n + 1;
    insert into t_pages select v_n, f.profile_id, f.cursor from public.get_discovery_feed(7, v_cur) f;
    select t.cursor into v_cur from t_pages t where t.n = v_n order by t.cursor desc limit 1;
    exit when v_cur is null or v_n > 20;
  end loop;
end;
$$;
select results_eq($$select count(*)::int, count(distinct profile_id)::int from t_pages$$, $$values (61, 61)$$,
  'paging (7 per page) visits all 61 cards exactly once');

reset role;
set local role anon;
select throws_ok($$select * from public.get_discovery_feed()$$, '42501', null, 'anon cannot call the feed');

select * from finish();
rollback;
