begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

select ok((select relrowsecurity from pg_class where oid = 'public.seeker_prefs'::regclass), 'RLS enabled on seeker_prefs');
select ok(not has_function_privilege('anon', 'private.is_onboarded_as(public.user_role)', 'execute'), 'anon cannot execute is_onboarded_as');

-- a = onboarded seeker, b = onboarded host, c = not onboarded, d = onboarded seeker
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test'),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c@example.test'),
  ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'd@example.test');
update public.profiles set display_name = 'x', birthdate = '1995-01-01', role = 'seeker', onboarding_done = true
 where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d');
update public.profiles set display_name = 'x', birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where id = '00000000-0000-0000-0000-00000000000b';
insert into public.seeker_prefs (profile_id, city, location, budget_max)
  values ('00000000-0000-0000-0000-00000000000d', 'Hamburg', 'SRID=4326;POINT(9.99 53.55)', 600);
alter table public.seeker_prefs disable trigger seeker_prefs_set_updated_at;

set local role authenticated;

-- Role gate
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$insert into public.seeker_prefs (city, budget_max) values ('Berlin', 500)$$, '42501', null, 'host cannot create seeker_prefs');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok($$insert into public.seeker_prefs (city, budget_max) values ('Berlin', 500)$$, '42501', null, 'not-onboarded user cannot create seeker_prefs');
select ok(not private.is_onboarded_as('seeker'), 'is_onboarded_as false before onboarding');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select ok(private.is_onboarded_as('seeker') and not private.is_onboarded_as('host'), 'is_onboarded_as matches the caller''s role');
select throws_ok($$insert into public.seeker_prefs (profile_id, city, budget_max) values ('00000000-0000-0000-0000-00000000000c', 'Berlin', 500)$$, '42501', null, 'A cannot create prefs for someone else');

-- Constraints (valid owner, invalid data)
select throws_ok($$insert into public.seeker_prefs (city, budget_min, budget_max) values ('Berlin', 700, 500)$$, '23514', null, 'budget_min > budget_max rejected');
select throws_ok($$insert into public.seeker_prefs (city, budget_min, budget_max) values ('Berlin', -1, 500)$$, '23514', null, 'negative budget rejected');
select throws_ok($$insert into public.seeker_prefs (city, budget_max) values ('Berlin', 10001)$$, '23514', null, 'budget above cap rejected');
select throws_ok($$insert into public.seeker_prefs (city, budget_max, radius_km) values ('Berlin', 500, 0)$$, '23514', null, 'radius 0 rejected');
select throws_ok($$insert into public.seeker_prefs (city, budget_max, radius_km) values ('Berlin', 500, 101)$$, '23514', null, 'radius > 100 rejected');
select throws_ok($$insert into public.seeker_prefs (city, budget_max, move_in_from, move_in_to) values ('Berlin', 500, '2027-03-01', '2027-02-01')$$, '23514', null, 'move-in dates out of order rejected');
select throws_ok($$insert into public.seeker_prefs (city, budget_max, stay_months) values ('Berlin', 500, 0)$$, '23514', null, 'stay_months 0 rejected');
select throws_ok($$insert into public.seeker_prefs (city, budget_max) values ('   ', 500)$$, '23514', null, 'blank city rejected');
select throws_ok($$insert into public.seeker_prefs (city, budget_max, preferred_wg_types) values ('Berlin', 500, array['zweck_wg', null]::public.wg_type[])$$, '23514', null, 'null wg_type in array rejected');
select throws_ok($$insert into public.seeker_prefs (city, budget_max, preferred_wg_types) values ('Berlin', 500, array['luxus_wg']::public.wg_type[])$$, '22P02', null, 'unknown wg_type rejected');

select lives_ok($$insert into public.seeker_prefs (city, location, radius_km, budget_min, budget_max, move_in_from, move_in_to, stay_months, preferred_wg_types)
  values ('Berlin', 'SRID=4326;POINT(13.40 52.52)', 15, 300, 650, '2027-01-01', '2027-03-01', 12, array['studenten_wg', 'gemischte_wg']::public.wg_type[])$$, 'seeker creates own prefs');
select throws_ok($$insert into public.seeker_prefs (city, budget_max) values ('Berlin', 500)$$, '23505', null, 'only one prefs row per seeker');

-- Read/update isolation
select results_eq($$select profile_id from public.seeker_prefs$$, $$values ('00000000-0000-0000-0000-00000000000a'::uuid)$$, 'A sees only own prefs (no location of others)');
select lives_ok($$update public.seeker_prefs set budget_max = 700, radius_km = 20 where profile_id = '00000000-0000-0000-0000-00000000000a'$$, 'A updates own prefs');
select throws_ok($$update public.seeker_prefs set profile_id = '00000000-0000-0000-0000-00000000000c'$$, '42501', null, 'profile_id cannot be moved to another user');
select lives_ok($$insert into public.seeker_prefs (profile_id, city, budget_max) values ('00000000-0000-0000-0000-00000000000a', 'Berlin', 800)
  on conflict (profile_id) do update set profile_id = excluded.profile_id, city = excluded.city, budget_max = excluded.budget_max$$, 'upsert (PostgREST style) on own row works');
select is((select budget_max from public.seeker_prefs where profile_id = '00000000-0000-0000-0000-00000000000a'), 800, 'upsert updated own row');
select throws_ok($$insert into public.seeker_prefs (profile_id, city, budget_max) values ('00000000-0000-0000-0000-00000000000d', 'Berlin', 1)
  on conflict (profile_id) do update set profile_id = excluded.profile_id, budget_max = excluded.budget_max$$, '42501', null, 'upsert onto another seeker''s row rejected');
select throws_ok($$update public.seeker_prefs set created_at = now()$$, '42501', null, 'created_at is not updatable');
update public.seeker_prefs set budget_max = 9999 where profile_id = '00000000-0000-0000-0000-00000000000d';
delete from public.seeker_prefs where profile_id = '00000000-0000-0000-0000-00000000000d';

reset role;
select results_eq($$select budget_max from public.seeker_prefs where profile_id = '00000000-0000-0000-0000-00000000000d'$$, $$values (600)$$, 'A could not update or delete D''s prefs');
update public.seeker_prefs set updated_at = '2000-01-01' where profile_id = '00000000-0000-0000-0000-00000000000a';
alter table public.seeker_prefs enable trigger seeker_prefs_set_updated_at;
update public.seeker_prefs set radius_km = 25 where profile_id = '00000000-0000-0000-0000-00000000000a';
select ok((select updated_at > '2000-01-01' from public.seeker_prefs where profile_id = '00000000-0000-0000-0000-00000000000a'), 'updated_at trigger fires');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$delete from public.seeker_prefs where profile_id = '00000000-0000-0000-0000-00000000000a'$$, 'A deletes own prefs');
select is((select count(*)::int from public.seeker_prefs), 0, 'own prefs gone');

reset role;
set local role anon;
select throws_ok($$select * from public.seeker_prefs$$, '42501', null, 'anon cannot read seeker_prefs');

select * from finish();
rollback;
