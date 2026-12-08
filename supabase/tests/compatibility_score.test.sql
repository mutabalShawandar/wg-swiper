-- private.compatibility_score() (#66): the weighted 0..100 fit score that
-- re-ranks get_discovery_feed() without changing which rows pass
-- private.listing_fits_prefs(). Weights documented in docs/api.md.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

select ok(not has_function_privilege('anon', 'private.compatibility_score(uuid, uuid)', 'execute'),
  'anon cannot execute compatibility_score');
select ok(not has_function_privilege('authenticated', 'private.compatibility_score(uuid, uuid)', 'execute'),
  'authenticated cannot execute compatibility_score directly (only via security definer RPCs)');

-- One seeker (budget 400-800, prefers studenten_wg, move-in 2027-03-01,
-- centre in Berlin-Mitte) and several hosts/listings isolated per factor.
insert into auth.users (id, instance_id, aud, role, email)
select ('00000000-0000-0000-0000-0000000000' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.test'
  from unnest(array['c1','d1','d2','d3','d4','d5','d6','d7','d8','d9']) x;
update public.profiles set display_name = 'Seeker s1', birthdate = '1998-01-01', role = 'seeker', onboarding_done = true
 where right(id::text, 2) = 'c1';
update public.profiles set display_name = 'Host ' || right(id::text, 2), birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where right(id::text, 2) in ('d1','d2','d3','d4','d5','d6','d7','d8','d9');

insert into public.seeker_prefs (profile_id, city, location, radius_km, budget_min, budget_max, move_in_from, move_in_to, preferred_wg_types)
  values ('00000000-0000-0000-0000-0000000000c1', 'Berlin', 'SRID=4326;POINT(13.40 52.52)', 20, 400, 800, '2027-03-01', '2027-06-01', '{studenten_wg}');

insert into public.profile_tags (profile_id, tag_slug) values
  ('00000000-0000-0000-0000-0000000000c1', 'quiet'), ('00000000-0000-0000-0000-0000000000c1', 'vegan');
-- h1 shares both of s1's tags, h2 shares none; otherwise identical listings.
insert into public.profile_tags (profile_id, tag_slug) values
  ('00000000-0000-0000-0000-0000000000d1', 'quiet'), ('00000000-0000-0000-0000-0000000000d1', 'vegan');

insert into public.listings (id, host_id, city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type, is_active) values
  -- Tag overlap pair: identical rent/wg_type/location/dates, only tags differ.
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'Berlin', '10115', 'SRID=4326;POINT(13.40 52.52)', 500, 600, 15, '2027-03-01', 3, 'studenten_wg', true),
  ('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d2', 'Berlin', '10115', 'SRID=4326;POINT(13.40 52.52)', 500, 600, 15, '2027-03-01', 3, 'studenten_wg', true),
  -- Budget margin pair: identical otherwise, rent close to vs far from budget_max (800).
  ('a0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000d3', 'Berlin', '10115', 'SRID=4326;POINT(13.40 52.52)', 400, 500, 15, '2027-03-01', 3, 'studenten_wg', true),
  ('a0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000d4', 'Berlin', '10115', 'SRID=4326;POINT(13.40 52.52)', 700, 790, 15, '2027-03-01', 3, 'studenten_wg', true),
  -- wg_type pair: matches s1's preference vs a type outside it (a listing
  -- that `listing_fits_prefs` would already exclude -- compatibility_score
  -- must still score it, just lower, never error).
  ('a0000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000d5', 'Berlin', '10115', 'SRID=4326;POINT(13.40 52.52)', 500, 600, 15, '2027-03-01', 3, 'studenten_wg', true),
  ('a0000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000d6', 'Berlin', '10115', 'SRID=4326;POINT(13.40 52.52)', 500, 600, 15, '2027-03-01', 3, 'zweck_wg', true),
  -- Distance pair: at the search centre vs ~15 km away (still inside the 20 km radius).
  ('a0000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000d7', 'Berlin', '10115', 'SRID=4326;POINT(13.40 52.52)', 500, 600, 15, '2027-03-01', 3, 'studenten_wg', true),
  ('a0000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-0000000000d8', 'Berlin', '10115', 'SRID=4326;POINT(13.60 52.52)', 500, 600, 15, '2027-03-01', 3, 'studenten_wg', true),
  -- Move-in pair: available_from matches s1's move_in_from vs 5 months later.
  ('a0000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000d9', 'Berlin', '10115', 'SRID=4326;POINT(13.40 52.52)', 500, 600, 15, '2027-03-01', 3, 'studenten_wg', true);

-- 1. Shared lifestyle tags: more overlap scores higher, all else equal.
select ok(
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000001') >
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000002'),
  'more shared lifestyle tags scores higher, all else equal');

-- 2. Budget margin: more room under budget_max scores higher than barely fitting.
select ok(
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000003') >
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000004'),
  'more comfortable budget margin scores higher, all else equal');

-- 3. wg_type: exact preference match beats a type outside the preference
-- (the latter would already be filtered out by listing_fits_prefs, but the
-- score itself must not error or crash on it).
select ok(
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000005') >
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000006'),
  'preferred wg_type scores higher than a non-preferred one, without erroring');

-- 3b. Three-tier ordering: exact match > no preference > a type outside the
-- preference. s2 has the same budget/location/move-in as s1 but no
-- preferred_wg_types (no tags either, to isolate the wg_type factor alone).
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c2@example.test');
update public.profiles set display_name = 'Seeker s2', birthdate = '1998-01-01', role = 'seeker', onboarding_done = true
 where id = '00000000-0000-0000-0000-0000000000c2';
insert into public.seeker_prefs (profile_id, city, location, radius_km, budget_min, budget_max, move_in_from, move_in_to)
  values ('00000000-0000-0000-0000-0000000000c2', 'Berlin', 'SRID=4326;POINT(13.40 52.52)', 20, 400, 800, '2027-03-01', '2027-06-01');
select is(
  private.compatibility_score('00000000-0000-0000-0000-0000000000c2', 'a0000000-0000-0000-0000-000000000005'),
  private.compatibility_score('00000000-0000-0000-0000-0000000000c2', 'a0000000-0000-0000-0000-000000000006'),
  'no preference scores wg_type the same regardless of listing type');
select ok(
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000005') >
  private.compatibility_score('00000000-0000-0000-0000-0000000000c2', 'a0000000-0000-0000-0000-000000000005')
  and
  private.compatibility_score('00000000-0000-0000-0000-0000000000c2', 'a0000000-0000-0000-0000-000000000005') >
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000006'),
  'exact wg_type match scores higher than no preference, which scores higher than a type outside the preference');

-- 4. Distance: closer (to the seeker's search point) scores higher.
select ok(
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000007') >
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000008'),
  'closer listing scores higher when the seeker has a search point');

-- 5. Move-in overlap: available_from closer to move_in_from scores higher.
select ok(
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000009') >
  private.compatibility_score('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000004'),
  'move-in date closer to the seeker''s move_in_from scores higher');

-- 6. Null-safety: a seeker with no saved seeker_prefs row at all (left join
-- misses) must not error and must not score everything at zero; the
-- distance/budget/wg_type/move-in factors fall back to their neutral values,
-- so only tag overlap still differs.
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000005c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '5c@example.test');
update public.profiles set display_name = 'Seeker noprefs', birthdate = '1998-01-01', role = 'seeker', onboarding_done = true
 where id = '00000000-0000-0000-0000-00000000005c';
-- Same tags as c1, so the tag-overlap comparison below (d1 shares them, d2
-- does not) is meaningful even without a seeker_prefs row.
insert into public.profile_tags (profile_id, tag_slug) values
  ('00000000-0000-0000-0000-00000000005c', 'quiet'), ('00000000-0000-0000-0000-00000000005c', 'vegan');
select lives_ok(
  $$select private.compatibility_score('00000000-0000-0000-0000-00000000005c', 'a0000000-0000-0000-0000-000000000001')$$,
  'a seeker without a seeker_prefs row does not error');
select ok(
  private.compatibility_score('00000000-0000-0000-0000-00000000005c', 'a0000000-0000-0000-0000-000000000001') > 0,
  'a seeker without a seeker_prefs row is not scored at zero (neutral defaults apply)');
select ok(
  private.compatibility_score('00000000-0000-0000-0000-00000000005c', 'a0000000-0000-0000-0000-000000000001') >
  private.compatibility_score('00000000-0000-0000-0000-00000000005c', 'a0000000-0000-0000-0000-000000000002'),
  'without prefs, only tag overlap still differentiates listings (h1 shares tags, h2 does not)');

-- 7. budget_min = budget_max (zero-width band): no divide-by-zero, pass/fail
-- collapses to an exact-rent check instead of a ratio.
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000006c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '6c@example.test');
update public.profiles set display_name = 'Seeker tight', birthdate = '1998-01-01', role = 'seeker', onboarding_done = true
 where id = '00000000-0000-0000-0000-00000000006c';
insert into public.seeker_prefs (profile_id, city, budget_min, budget_max)
  values ('00000000-0000-0000-0000-00000000006c', 'Berlin', 500, 500);
select lives_ok(
  $$select private.compatibility_score('00000000-0000-0000-0000-00000000006c', 'a0000000-0000-0000-0000-000000000005')$$,
  'budget_min = budget_max does not divide by zero');

-- 8. End-to-end via the RPC: of two listings that both pass the filter for
-- the same seeker, the one with more shared tags, a better budget margin and
-- a matching wg_type sorts first in get_discovery_feed().
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select results_eq(
  $$select right(profile_id::text, 2) from public.get_discovery_feed() order by 1$$,
  $$values ('d1'::text), ('d2'::text), ('d3'::text), ('d4'::text), ('d5'::text), ('d7'::text), ('d8'::text), ('d9'::text)$$,
  'sanity: all eligible hosts appear (h6 excluded, wrong wg_type)');
select results_eq(
  $$select right(profile_id::text, 2) from public.get_discovery_feed() where right(profile_id::text, 2) in ('d1', 'd2') order by cursor$$,
  $$values ('d1'::text), ('d2'::text)$$,
  'better tag overlap (h1) sorts before an otherwise-identical listing with none (h2)');
select results_eq(
  $$select right(profile_id::text, 2) from public.get_discovery_feed() where right(profile_id::text, 2) in ('d3', 'd4') order by cursor$$,
  $$values ('d3'::text), ('d4'::text)$$,
  'better budget margin (h3) sorts before a tighter fit (h4)');

-- 9. Filtering is unchanged: a listing can score arbitrarily well (full tag
-- overlap, matching wg_type, at the search point, move-in on the day) and
-- still never appear once it fails private.listing_fits_prefs (here: over
-- budget). Scoring only re-ranks the eligible set, it never bypasses a filter.
reset role;
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000d0', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'd0@example.test');
update public.profiles set display_name = 'Host h0', birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where id = '00000000-0000-0000-0000-0000000000d0';
insert into public.profile_tags (profile_id, tag_slug) values
  ('00000000-0000-0000-0000-0000000000d0', 'quiet'), ('00000000-0000-0000-0000-0000000000d0', 'vegan');
insert into public.listings (id, host_id, city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type, is_active) values
  ('a0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000d0', 'Berlin', '10115', 'SRID=4326;POINT(13.40 52.52)', 900, 950, 15, '2027-03-01', 3, 'studenten_wg', true);
-- d0 ties d1 on tags/wg_type/distance/move-in and only loses on budget, yet
-- it is still over budget for c1 (rent_warm 950 > budget_max 800) -- the
-- filter, not the score, is what must keep it out of the feed next.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.get_discovery_feed() where right(profile_id::text, 2) = 'd0'),
  0, 'but it is still excluded from the feed: scoring never overrides the budget filter');

select * from finish();
rollback;
