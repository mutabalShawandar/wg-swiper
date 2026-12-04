-- A user who was blocked must not be able to tell from swipe() responses:
-- "target blocked me" must look exactly like "target never liked me back".
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- a1 seeker. Hosts: x1/x2/x3 blocked a1 (x3 had liked a1 before blocking);
-- n1/n2 never swiped a1 and blocked nobody.
insert into auth.users (id, instance_id, aud, role, email)
select ('00000000-0000-0000-0000-0000000000' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.test'
  from unnest(array['a1', 'c1', 'c2', 'c3', 'd1', 'd2']) x;
update public.profiles set display_name = 'S', birthdate = '1998-01-01', role = 'seeker', onboarding_done = true
 where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set display_name = 'H', birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where right(id::text, 2) in ('c1', 'c2', 'c3', 'd1', 'd2');
insert into public.swipes (swiper_id, target_id, direction) values
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000a1', 'like');
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000a1');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

-- First like
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000c1', 'like')$$,
  $$values (false, null::uuid)$$, 'first like on a blocker: (false, null)');
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000d1', 'like')$$,
  $$values (false, null::uuid)$$, 'first like on a non-responder: (false, null)');

-- Repeat like
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000c1', 'like')$$, '23505', 'already swiped', 'repeat like on a blocker: 23505');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000d1', 'like')$$, '23505', 'already swiped', 'repeat like on a non-responder: 23505');

-- like -> pass
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000c1', 'pass')$$, '23505', 'already swiped', 'like -> pass on a blocker: 23505');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000d1', 'pass')$$, '23505', 'already swiped', 'like -> pass on a non-responder: 23505');

-- pass, repeat pass, pass -> like
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000c2', 'pass')$$,
  $$values (false, null::uuid)$$, 'pass on a blocker: (false, null)');
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000d2', 'pass')$$,
  $$values (false, null::uuid)$$, 'pass on a non-responder: (false, null)');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000c2', 'pass')$$, '23505', 'already swiped', 'repeat pass on a blocker: 23505');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000d2', 'pass')$$, '23505', 'already swiped', 'repeat pass on a non-responder: 23505');
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000c2', 'like')$$,
  $$values (false, null::uuid)$$, 'pass -> like on a blocker: (false, null)');
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000d2', 'like')$$,
  $$values (false, null::uuid)$$, 'pass -> like on a non-responder: (false, null)');

-- The blocker had liked a1 before blocking: still no match
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000c3', 'like')$$,
  $$values (false, null::uuid)$$, 'like on a blocker who had liked you: no match');

-- a1's own view is the same shape for both kinds of target
select results_eq($$select right(target_id::text, 2), direction from public.swipes order by 1$$,
  $$values ('c1'::text, 'like'::public.swipe_direction), ('c2', 'like'), ('c3', 'like'), ('d1', 'like'), ('d2', 'like')$$,
  'swipes on blockers are stored and visible to the swiper like any other');
select is((select count(*)::int from public.matches), 0, 'no match visible to a1');

reset role;
select is((select count(*)::int from public.matches), 0, 'no match was created at all');

-- Unblock restores nothing: c3's earlier like is final, so the pair never matches
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$, 'P0002', null, 'blocker cannot swipe while blocking');
select lives_ok($$select public.unblock('00000000-0000-0000-0000-0000000000a1')$$, 'c3 unblocks a1');
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$, '23505', null, 'earlier like stays final after unblock: no match');

select * from finish();
rollback;
