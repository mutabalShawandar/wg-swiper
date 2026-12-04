-- A user who was blocked must not be able to tell from swipe() responses:
-- "target blocked me" must look exactly like "target never liked me back".
-- And an unblock must never revive the blocker's earlier like.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- a1 seeker. Hosts: c1/c2/c3 block a1 (c3 had liked a1 before blocking);
-- d1/d2 never swiped a1; e1/e2/e3 liked a1, block, then unblock.
insert into auth.users (id, instance_id, aud, role, email)
select ('00000000-0000-0000-0000-0000000000' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.test'
  from unnest(array['a1', 'c1', 'c2', 'c3', 'd1', 'd2', 'e1', 'e2', 'e3']) x;
update public.profiles set display_name = 'S', birthdate = '1998-01-01', role = 'seeker', onboarding_done = true
 where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set display_name = 'H', birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where right(id::text, 2) in ('c1', 'c2', 'c3', 'd1', 'd2', 'e1', 'e2', 'e3');

set local role authenticated;

-- Hosts like a1 (no match: a1 hasn't liked anyone yet), then block through the RPC
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}', true);
select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like');

reset role;
select private.apply_block(b, '00000000-0000-0000-0000-0000000000a1')
  from unnest(array['00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c3',
                    '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e3']::uuid[]) b;
select is((select count(*)::int from public.swipes where target_id = '00000000-0000-0000-0000-0000000000a1' and direction = 'like'), 0,
  'blocking turns the blocker''s like into a pass');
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

-- e1: liked a1, blocked; a1 passes during the block; e1 unblocks; a1 pass -> like
select results_eq($$select matched from public.swipe('00000000-0000-0000-0000-0000000000e1', 'pass')$$, $$values (false)$$, 'a1 passes e1 during the block');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
select lives_ok($$select public.unblock('00000000-0000-0000-0000-0000000000a1')$$, 'e1 unblocks a1');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000e1', 'like')$$,
  $$values (false, null::uuid)$$, 'pass -> like after unblock: the old like is not revived, no match');

-- e2: liked a1, blocked, unblocked; a1's first like
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select lives_ok($$select public.unblock('00000000-0000-0000-0000-0000000000a1')$$, 'e2 unblocks a1');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select results_eq($$select matched, match_id from public.swipe('00000000-0000-0000-0000-0000000000e2', 'like')$$,
  $$values (false, null::uuid)$$, 'first like after unblock: no match');

-- e3: liked a1, blocked, unblocked, likes again (new choice); then a1 likes -> match
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}', true);
select lives_ok($$select public.unblock('00000000-0000-0000-0000-0000000000a1')$$, 'e3 unblocks a1');
select results_eq($$select matched from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$, $$values (false)$$, 'e3 likes a1 again after unblock');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select results_eq($$select matched from public.swipe('00000000-0000-0000-0000-0000000000e3', 'like')$$, $$values (true)$$, 'a new like from the former blocker can match');

reset role;
select is((select count(*)::int from public.matches), 1, 'only the e3 match exists');

-- c3: a1 liked c3 during the block. c3 unblocks and actively likes again -> match
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select throws_ok($$select * from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$, 'P0002', null, 'blocker cannot swipe while blocking');
select results_eq($$select direction from public.swipes where target_id = '00000000-0000-0000-0000-0000000000a1'$$,
  $$values ('pass'::public.swipe_direction)$$, 'blocker sees their own like turned into a pass');
select lives_ok($$select public.unblock('00000000-0000-0000-0000-0000000000a1')$$, 'c3 unblocks a1');
select results_eq($$select matched from public.swipe('00000000-0000-0000-0000-0000000000a1', 'like')$$, $$values (true)$$,
  'former blocker re-likes after unblock + earlier like from the blocked user: match (new choice)');

select * from finish();
rollback;
