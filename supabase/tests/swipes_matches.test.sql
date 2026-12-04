begin;
create extension if not exists pgtap with schema extensions;
select plan(56);

-- Schema: RLS, no client writes, function privileges
select ok((select relrowsecurity from pg_class where oid = 'public.swipes'::regclass), 'RLS enabled on swipes');
select ok((select relrowsecurity from pg_class where oid = 'public.matches'::regclass), 'RLS enabled on matches');
select ok(not (has_table_privilege('authenticated', 'public.swipes', 'insert')
            or has_table_privilege('authenticated', 'public.swipes', 'update')
            or has_table_privilege('authenticated', 'public.swipes', 'delete')), 'authenticated has no write grant on swipes');
select ok(not (has_table_privilege('authenticated', 'public.matches', 'insert')
            or has_table_privilege('authenticated', 'public.matches', 'update')
            or has_table_privilege('authenticated', 'public.matches', 'delete')), 'authenticated has no write grant on matches');
select ok(not has_function_privilege('anon', 'public.swipe(uuid, public.swipe_direction)', 'execute'), 'anon cannot execute swipe');
select ok(not has_function_privilege('anon', 'private.swipe(uuid, public.swipe_direction)', 'execute'), 'anon cannot execute private.swipe');
select ok(not has_function_privilege('anon', 'public.unmatch(uuid)', 'execute'), 'anon cannot execute unmatch');
select ok(not has_function_privilege('anon', 'private.unmatch(uuid)', 'execute'), 'anon cannot execute private.unmatch');
select ok(not has_function_privilege('anon', 'public.get_matches()', 'execute'), 'anon cannot execute get_matches');
select ok(not has_function_privilege('anon', 'private.get_matches()', 'execute'), 'anon cannot execute private.get_matches');
select ok(not has_function_privilege('authenticated', 'private.lock_pair(uuid, uuid)', 'execute'), 'authenticated cannot execute private.lock_pair');
select ok((select bool_and(not prosecdef) from pg_proc
            where oid in ('public.swipe(uuid, public.swipe_direction)'::regprocedure, 'public.unmatch(uuid)'::regprocedure,
                          'public.get_matches()'::regprocedure)), 'exposed swipe/unmatch/get_matches are security invoker');

-- a1, a2 = onboarded seekers; b1, b2 = onboarded hosts; c1 = not onboarded
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a1@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a2@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b1@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b2@example.test'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c1@example.test');
update public.profiles set display_name = 'Sam', birthdate = '1998-03-10', role = 'seeker', onboarding_done = true
 where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2');
update public.profiles set display_name = 'Hanna', birthdate = '1990-06-01', role = 'host', onboarding_done = true
 where id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2');
update public.profiles set display_name = 'New', birthdate = '1990-06-01', role = 'host'
 where id = '00000000-0000-0000-0000-0000000000c1';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

-- Validation
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$, '22023', null, 'cannot swipe yourself');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a2', 'like')$$, 'P0002', null, 'cannot swipe the same role');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000c1', 'like')$$, 'P0002', null, 'cannot swipe a non-onboarded user');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000ff', 'like')$$, 'P0002', null, 'cannot swipe an unknown user');
select throws_ok($$select * from public.swipe(null, 'like')$$, '22004', null, 'target is required');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000b1', null)$$, '22004', null, 'direction is required');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000b1', 'superlike')$$, '22P02', null, 'unknown direction rejected');

-- Direct writes are denied
select throws_ok($$insert into public.swipes (swiper_id, target_id, direction) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'like')$$, '42501', null, 'client cannot insert swipes');
select throws_ok($$insert into public.matches (user_a, user_b) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1')$$, '42501', null, 'client cannot insert matches');

-- One-sided like: no match
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000b1', 'like')$$,
  $$values (false, null::uuid)$$, 'one-sided like does not match');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000b1', 'like')$$, '23505', null, 'repeat like rejected');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000b1', 'pass')$$, '23505', null, 'a like cannot become a pass');
select results_eq($$select matched from public.swipe('00000000-0000-0000-0000-0000000000b2', 'pass')$$,
  $$values (false)$$, 'pass recorded');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000b2', 'pass')$$, '23505', null, 'repeat pass rejected');
select is((select count(*)::int from public.swipes), 2, 'swiper sees own swipes');
select throws_ok($$update public.swipes set direction = 'like'$$, '42501', null, 'client cannot update swipes');
select throws_ok($$delete from public.swipes$$, '42501', null, 'client cannot delete swipes');

-- Not onboarded users cannot swipe
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$, '42501', null, 'non-onboarded user cannot swipe');

-- b1 cannot see that a1 liked them
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select is((select count(*)::int from public.swipes), 0, 'target cannot see swipes on them');
select is((select count(*)::int from public.matches), 0, 'no match yet');

-- Mutual like creates exactly one match
select results_eq($$select matched, match_id is not null from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$,
  $$values (true, true)$$, 'mutual like creates a match');
select is((select count(*)::int from public.matches), 1, 'participant b1 sees the match');
select ok((select user_a < user_b and unmatched_at is null from public.matches), 'pair stored ordered and active');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'pass')$$, 'P0002', null, 'cannot swipe an already matched user');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.matches), 1, 'participant a1 sees the match');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select is((select count(*)::int from public.matches), 0, 'non-participant sees no match');
select is((select count(*)::int from public.get_matches()), 0, 'non-participant get_matches is empty');

-- Re-swipe: b2 likes a1 (who passed), then a1 upgrades the pass to a like
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select results_eq($$select matched from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$,
  $$values (false)$$, 'like on someone who passed does not match');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select results_eq($$select matched from public.swipe('00000000-0000-0000-0000-0000000000b2', 'like')$$,
  $$values (true)$$, 'a pass can be upgraded to a like, which matches');
select is((select count(*)::int from public.swipes where direction = 'like'), 2, 'pass row became a like');

-- get_matches: counterpart card, age computed, no private columns
select is((select count(*)::int from public.get_matches()), 2, 'a1 has two active matches');
select ok((select bool_and(display_name = 'Hanna' and role = 'host' and age = extract(year from age(current_date, date '1990-06-01'))::int)
             from public.get_matches()), 'get_matches returns the counterpart with computed age');
select is((select array_agg(a order by a) from unnest((select proargnames from pg_proc where oid = 'public.get_matches()'::regprocedure)) a
            where a in ('birthdate', 'location', 'email')), null, 'get_matches has no birthdate/location/email columns');

-- unmatch
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
reset role;
create temp table t_match as
  select id from public.matches where user_b = '00000000-0000-0000-0000-0000000000b1' or user_a = '00000000-0000-0000-0000-0000000000b1';
grant select on t_match to authenticated;
set local role authenticated;
select throws_ok($$select public.unmatch((select id from t_match))$$, 'P0002', null, 'non-participant cannot unmatch');
select throws_ok($$select public.unmatch('00000000-0000-0000-0000-0000000000ff')$$, 'P0002', null, 'unknown match id rejected');
select throws_ok($$select public.unmatch(null)$$, 'P0002', null, 'null match id rejected');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select lives_ok($$select public.unmatch((select id from t_match))$$, 'participant unmatches');
select ok((select unmatched_at is not null from public.matches), 'unmatched_at set');
select lives_ok($$select public.unmatch((select id from t_match))$$, 'unmatch is idempotent');
select is((select count(*)::int from public.get_matches()), 0, 'unmatched match no longer listed');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$, 'P0002', null, 'cannot swipe again after unmatch');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.get_matches()), 1, 'a1 keeps only the active match');

reset role;
set local role anon;
select throws_ok($$select * from public.swipes$$, '42501', null, 'anon cannot read swipes');
select throws_ok($$select * from public.matches$$, '42501', null, 'anon cannot read matches');

select * from finish();
rollback;
