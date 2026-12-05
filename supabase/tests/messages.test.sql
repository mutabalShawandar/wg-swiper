begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- Schema: RLS, grants
select ok((select relrowsecurity from pg_class where oid = 'public.messages'::regclass), 'RLS enabled on messages');
select ok(not (has_table_privilege('authenticated', 'public.messages', 'update')
            or has_table_privilege('authenticated', 'public.messages', 'delete')), 'authenticated has no update/delete grant on messages');
select ok(has_table_privilege('authenticated', 'public.messages', 'select'), 'authenticated can select messages (gated by RLS)');
select ok(has_column_privilege('authenticated', 'public.messages', 'match_id', 'insert')
      and has_column_privilege('authenticated', 'public.messages', 'sender_id', 'insert')
      and has_column_privilege('authenticated', 'public.messages', 'body', 'insert'),
  'authenticated can insert match_id/sender_id/body (gated by RLS)');
select ok(not has_table_privilege('anon', 'public.messages', 'select'), 'anon has no select grant on messages');
select ok(not has_table_privilege('anon', 'public.messages', 'insert'), 'anon has no insert grant on messages');

-- a1, a2 seekers; b1, b2 hosts (all onboarded); c1 an unrelated non-participant.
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

-- Three independent matches, written directly (bypassing the swipe()/match
-- RPCs, which are already covered elsewhere): M1 = a1<->b1 stays active for
-- the core send/read/validation tests; M2 = a2<->b2 gets unmatched; M3 =
-- a1<->b2 gets blocked. Using separate pairs keeps the three scenarios from
-- interfering with each other.
reset role;
insert into public.swipes (swiper_id, target_id, direction) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'like'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'like'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'like'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2', 'like'),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'like'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', 'like');
insert into public.matches (user_a, user_b) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2'),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2');
create temp table t_matches as
  select id,
    case when user_a = '00000000-0000-0000-0000-0000000000a2' or user_b = '00000000-0000-0000-0000-0000000000a2' then 'm2'
         when user_b = '00000000-0000-0000-0000-0000000000b2' and user_a = '00000000-0000-0000-0000-0000000000a1' then 'm3'
         else 'm1' end as label
  from public.matches;
grant select on t_matches to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

-- M1 (active, a1<->b1): sending and reading
select lives_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), 'hi there')$$,
  'participant a1 sends a message (sender_id defaults to auth.uid())');
select is((select count(*)::int from public.messages where match_id = (select id from t_matches where label = 'm1')), 1,
  'sender sees their own message');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select is((select count(*)::int from public.messages where match_id = (select id from t_matches where label = 'm1')), 1,
  'the other participant reads the message');
select lives_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), 'hey!')$$,
  'the other participant replies');

-- Non-participant cannot read or write M1
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is((select count(*)::int from public.messages where match_id = (select id from t_matches where label = 'm1')), 0,
  'non-participant cannot read messages');
select throws_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), 'intruding')$$,
  '42501', null, 'non-participant cannot send into a match they are not part of');

-- Cannot spoof another participant's sender_id
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select throws_ok($$insert into public.messages (match_id, sender_id, body) values ((select id from t_matches where label = 'm1'), '00000000-0000-0000-0000-0000000000b1', 'spoofed')$$,
  '42501', null, 'cannot send as the other participant');

-- Unknown match id
select throws_ok($$insert into public.messages (match_id, body) values ('00000000-0000-0000-0000-00000000ffff', 'nope')$$,
  '42501', null, 'cannot send into an unknown match id');

-- Validation: empty, whitespace-only, too long, padding attack, boundary ok
select throws_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), '')$$,
  '23514', null, 'empty body rejected');
select throws_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), '   ')$$,
  '23514', null, 'whitespace-only body rejected');
select throws_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), repeat('x', 2001))$$,
  '23514', null, 'body over 2000 chars rejected');
select throws_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), repeat(' ', 2000) || 'x')$$,
  '23514', null, 'whitespace padding cannot be used to smuggle a longer raw body past the length check');
select lives_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), repeat('x', 2000))$$,
  'body of exactly 2000 chars accepted');
select lives_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), 'x')$$,
  'single-character body accepted');
select lives_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm1'), '  hi  ')$$,
  'real content surrounded by whitespace is accepted (not stripped, just validated)');

-- No update/delete, even on your own message
select throws_ok($$update public.messages set body = 'edited' where match_id = (select id from t_matches where label = 'm1')$$,
  '42501', null, 'client cannot update messages');
select throws_ok($$delete from public.messages where match_id = (select id from t_matches where label = 'm1')$$,
  '42501', null, 'client cannot delete messages');

-- M2 (a2<->b2): send once while active, then unmatch, then verify history
-- stays readable for both sides but new sends are rejected for both sides.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select lives_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm2'), 'before unmatch')$$,
  'a2 sends a message while M2 is active');
select lives_ok($$select public.unmatch((select id from t_matches where label = 'm2'))$$, 'a2 unmatches M2');
select is((select count(*)::int from public.messages where match_id = (select id from t_matches where label = 'm2')), 1,
  'a2 still reads message history after unmatching');
select throws_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm2'), 'after unmatch')$$,
  '42501', null, 'a2 cannot send new messages into an unmatched conversation');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.messages where match_id = (select id from t_matches where label = 'm2')), 1,
  'b2 still reads message history after being unmatched');
select throws_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm2'), 'after unmatch too')$$,
  '42501', null, 'b2 cannot send new messages into an unmatched conversation either');

-- M3 (a1<->b2): send once while active, then a1 blocks b2 (which ends the
-- match the same way unmatch does), then verify the same read/write split.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select lives_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm3'), 'before block')$$,
  'a1 sends a message while M3 is active');
select lives_ok($$select public.block('00000000-0000-0000-0000-0000000000b2')$$, 'a1 blocks b2, ending M3');
select is((select count(*)::int from public.messages where match_id = (select id from t_matches where label = 'm3')), 1,
  'a1 (blocker) still reads message history after blocking');
select throws_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm3'), 'after block')$$,
  '42501', null, 'a1 cannot send into a conversation they blocked the other side out of');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.messages where match_id = (select id from t_matches where label = 'm3')), 1,
  'b2 (blocked) still reads message history');
select throws_ok($$insert into public.messages (match_id, body) values ((select id from t_matches where label = 'm3'), 'after block too')$$,
  '42501', null, 'b2 cannot send to a1 after being blocked');

-- Account deletion cascades: deleting a1 removes M1 and M3's matches (and
-- thus their messages) plus any message a1 sent elsewhere.
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
select is((select count(*)::int from public.messages where match_id in (select id from t_matches where label in ('m1', 'm3'))), 0,
  'deleting a participant cascades to their matches'' messages');

set local role anon;
select throws_ok($$select * from public.messages$$, '42501', null, 'anon cannot read messages');
select throws_ok($$insert into public.messages (match_id, body) values ('00000000-0000-0000-0000-00000000ffff', 'x')$$,
  '42501', null, 'anon cannot insert messages');

select * from finish();
rollback;
