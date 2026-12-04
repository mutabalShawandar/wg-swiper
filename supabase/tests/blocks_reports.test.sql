begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

-- Schema
select ok((select relrowsecurity from pg_class where oid = 'public.blocks'::regclass), 'RLS enabled on blocks');
select ok((select relrowsecurity from pg_class where oid = 'public.reports'::regclass), 'RLS enabled on reports');
select ok(not (has_table_privilege('authenticated', 'public.blocks', 'insert')
            or has_table_privilege('authenticated', 'public.blocks', 'update')
            or has_table_privilege('authenticated', 'public.blocks', 'delete')), 'authenticated has no write grant on blocks');
select ok(not (has_table_privilege('authenticated', 'public.reports', 'insert')
            or has_table_privilege('authenticated', 'public.reports', 'update')
            or has_table_privilege('authenticated', 'public.reports', 'delete')), 'authenticated has no write grant on reports');
select ok(not has_function_privilege('anon', 'public.block(uuid)', 'execute'), 'anon cannot execute block');
select ok(not has_function_privilege('anon', 'private.block(uuid)', 'execute'), 'anon cannot execute private.block');
select ok(not has_function_privilege('anon', 'public.unblock(uuid)', 'execute'), 'anon cannot execute unblock');
select ok(not has_function_privilege('anon', 'private.unblock(uuid)', 'execute'), 'anon cannot execute private.unblock');
select ok(not has_function_privilege('anon', 'public.report_user(uuid, public.report_reason, text)', 'execute'), 'anon cannot execute report_user');
select ok(not has_function_privilege('anon', 'private.report_user(uuid, public.report_reason, text)', 'execute'), 'anon cannot execute private.report_user');
select ok(not has_function_privilege('authenticated', 'private.apply_block(uuid, uuid)', 'execute'), 'authenticated cannot execute private.apply_block');
select ok((select bool_and(not prosecdef) from pg_proc
            where oid in ('public.block(uuid)'::regprocedure, 'public.unblock(uuid)'::regprocedure,
                          'public.report_user(uuid, public.report_reason, text)'::regprocedure)), 'exposed block/unblock/report_user are security invoker');

-- a1, a2 seekers; b1, b2 hosts (all onboarded); c1 not onboarded.
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a1@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a2@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b1@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b2@example.test'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c1@example.test');
update public.profiles set display_name = 'S', birthdate = '1998-01-01', role = 'seeker', onboarding_done = true
 where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2');
update public.profiles set display_name = 'H', birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2');

-- a1 and b1 are matched
insert into public.swipes (swiper_id, target_id, direction) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'like'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'like');
insert into public.matches (user_a, user_b) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

-- block validation
select throws_ok($$select public.block('00000000-0000-0000-0000-0000000000a1')$$, '22023', null, 'cannot block yourself');
select throws_ok($$select public.block('00000000-0000-0000-0000-0000000000ff')$$, 'P0002', null, 'cannot block an unknown user');
select throws_ok($$select public.block(null)$$, '22004', null, 'block target required');
select throws_ok($$insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2')$$, '42501', null, 'client cannot insert blocks');

-- Blocking ends the match
select lives_ok($$select public.block('00000000-0000-0000-0000-0000000000b1')$$, 'a1 blocks b1');
select lives_ok($$select public.block('00000000-0000-0000-0000-0000000000b1')$$, 'block is idempotent');
select is((select count(*)::int from public.blocks), 1, 'blocker sees own block');
select ok((select unmatched_at is not null from public.matches), 'block ended the match');
select is((select count(*)::int from public.get_matches()), 0, 'ended match not listed');
select throws_ok($$delete from public.blocks$$, '42501', null, 'client cannot delete blocks directly');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select is((select count(*)::int from public.blocks), 0, 'blocked user cannot see the block');
select is((select count(*)::int from public.get_matches()), 0, 'match ended for the other side too');

-- b2 blocks a2: the blocker gets P0002; the blocked side sees normal
-- "no like-back" responses (detailed in swipe_block_privacy.test.sql)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select lives_ok($$select public.block('00000000-0000-0000-0000-0000000000a2')$$, 'b2 blocks a2');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a2', 'like')$$, 'P0002', null, 'blocker cannot swipe the blocked user');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000b2', 'like')$$,
  $$values (false, null::uuid)$$, 'blocked user''s like is recorded like any unanswered like');
select lives_ok($$select public.unblock('00000000-0000-0000-0000-0000000000b2')$$, 'unblocking a block you did not create is a no-op');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000b2', 'like')$$, '23505', null, 'repeat like gives the normal 23505');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select lives_ok($$select public.unblock('00000000-0000-0000-0000-0000000000a2')$$, 'b2 unblocks a2');
select is((select count(*)::int from public.blocks), 0, 'block removed');
select results_eq($$select matched from public.swipe('00000000-0000-0000-0000-0000000000a2', 'like')$$, $$values (true)$$,
  'after unblock, the former blocker liking back of their own accord matches');
select throws_ok($$select public.unblock(null)$$, '22004', null, 'unblock target required');

-- Reports
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select ok((select public.report_user('00000000-0000-0000-0000-0000000000b2', 'spam', '  sends ads  ') is not null), 'report filed, id returned');
select results_eq($$select reported_id, reason, details from public.reports$$,
  $$values ('00000000-0000-0000-0000-0000000000b2'::uuid, 'spam'::public.report_reason, 'sends ads'::text)$$, 'reporter sees own report, details trimmed');
select is((select count(*)::int from public.blocks where blocked_id = '00000000-0000-0000-0000-0000000000b2'), 1, 'reporting also blocks');
select ok((select public.report_user('00000000-0000-0000-0000-0000000000b2', 'other') is not null), 'report without details');
select is((select details from public.reports where reason = 'other'), null, 'missing details stored as null');
select throws_ok($$select public.report_user('00000000-0000-0000-0000-0000000000b2', 'other', repeat('x', 1001))$$, '23514', null, 'details over 1000 chars rejected');
select throws_ok($$select public.report_user('00000000-0000-0000-0000-0000000000a2', 'spam')$$, '22023', null, 'cannot report yourself');
select throws_ok($$select public.report_user('00000000-0000-0000-0000-0000000000ff', 'spam')$$, 'P0002', null, 'cannot report an unknown user');
select throws_ok($$select public.report_user('00000000-0000-0000-0000-0000000000b2', null)$$, '22004', null, 'reason required');
select throws_ok($$select public.report_user('00000000-0000-0000-0000-0000000000b2', 'rude')$$, '22P02', null, 'unknown reason rejected');
select throws_ok($$insert into public.reports (reporter_id, reported_id, reason) values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'spam')$$, '42501', null, 'client cannot insert reports');
select throws_ok($$update public.reports set details = 'x'$$, '42501', null, 'client cannot update reports');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.reports), 0, 'reported user cannot see reports about them');

-- A not-onboarded user can still block and report (safety always works)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select lives_ok($$select public.report_user('00000000-0000-0000-0000-0000000000b1', 'harassment', 'x')$$, 'non-onboarded user can report');
select is((select count(*)::int from public.reports), 1, 'and sees only their own report');

-- Account deletion cascades through every table that references the profile
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000b2';
select is((select count(*)::int from public.swipes where '00000000-0000-0000-0000-0000000000b2' in (swiper_id, target_id))
         + (select count(*)::int from public.matches where '00000000-0000-0000-0000-0000000000b2' in (user_a, user_b))
         + (select count(*)::int from public.blocks where '00000000-0000-0000-0000-0000000000b2' in (blocker_id, blocked_id))
         + (select count(*)::int from public.reports where '00000000-0000-0000-0000-0000000000b2' in (reporter_id, reported_id)),
  0, 'deleting an account removes its swipes, matches, blocks and reports');

set local role anon;
select throws_ok($$select * from public.blocks$$, '42501', null, 'anon cannot read blocks');
select throws_ok($$select * from public.reports$$, '42501', null, 'anon cannot read reports');

select * from finish();
rollback;
