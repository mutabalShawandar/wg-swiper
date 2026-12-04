begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

select ok((select relrowsecurity from pg_class where oid = 'public.profile_photos'::regclass), 'RLS enabled on profile_photos');
select ok(not has_function_privilege('anon', 'public.reorder_profile_photos(uuid[])', 'execute'), 'anon cannot execute reorder_profile_photos');
select ok((select not prosecdef from pg_proc where oid = 'public.reorder_profile_photos(uuid[])'::regprocedure), 'reorder_profile_photos is security invoker');

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test');
insert into public.profile_photos (id, profile_id, path, position) values
  ('10000000-0000-0000-0000-0000000000b0', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b/b0.jpg', 0);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select lives_ok($$insert into public.profile_photos (path, position) values ('00000000-0000-0000-0000-00000000000a/a0.jpg', 0)$$, 'A adds photo 0');
select lives_ok($$insert into public.profile_photos (path, position) values ('00000000-0000-0000-0000-00000000000a/a1.jpg', 1)$$, 'A adds photo 1');

-- Constraints
select throws_ok($$insert into public.profile_photos (path, position) values ('00000000-0000-0000-0000-00000000000a/dup.jpg', 0)$$, '23505', null, 'duplicate position rejected');
select throws_ok($$insert into public.profile_photos (path, position) values ('00000000-0000-0000-0000-00000000000a/x.jpg', 6)$$, '23514', null, 'position > 5 rejected');
select throws_ok($$insert into public.profile_photos (path, position) values ('00000000-0000-0000-0000-00000000000a/x.jpg', -1)$$, '23514', null, 'negative position rejected');
select throws_ok($$insert into public.profile_photos (path, position) values ('00000000-0000-0000-0000-00000000000b/x.jpg', 2)$$, '23514', null, 'path in another user''s folder rejected');
select throws_ok($$insert into public.profile_photos (path, position) values ('00000000-0000-0000-0000-00000000000a/../b/x.jpg', 2)$$, '23514', null, 'path traversal rejected');
select throws_ok($$insert into public.profile_photos (path, position) values ('/00000000-0000-0000-0000-00000000000a/x.jpg', 2)$$, '23514', null, 'absolute path rejected');
select throws_ok($$insert into public.profile_photos (path, position) values ('00000000-0000-0000-0000-00000000000a/.hidden', 2)$$, '23514', null, 'dot file rejected');

-- Ownership and column grants
select throws_ok($$insert into public.profile_photos (profile_id, path, position) values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b/x.jpg', 2)$$, '42501', null, 'A cannot add a photo to B');
select is((select count(*)::int from public.profile_photos), 2, 'A sees only own photos');
select throws_ok($$update public.profile_photos set path = '00000000-0000-0000-0000-00000000000a/z.jpg' where path = '00000000-0000-0000-0000-00000000000a/a0.jpg'$$, '42501', null, 'path is not updatable');
select throws_ok($$update public.profile_photos set profile_id = '00000000-0000-0000-0000-00000000000b' where path = '00000000-0000-0000-0000-00000000000a/a0.jpg'$$, '42501', null, 'profile_id is not updatable');
select lives_ok($$update public.profile_photos set position = 1 - position$$, 'single-statement swap works (deferrable unique)');

update public.profile_photos set position = 5 where id = '10000000-0000-0000-0000-0000000000b0';
delete from public.profile_photos where id = '10000000-0000-0000-0000-0000000000b0';

-- reorder_profile_photos
select lives_ok($$select public.reorder_profile_photos(array[(select id from public.profile_photos where path = '00000000-0000-0000-0000-00000000000a/a0.jpg'), (select id from public.profile_photos where path = '00000000-0000-0000-0000-00000000000a/a1.jpg')])$$, 'reorder with own ids');
select results_eq($$select path from public.profile_photos order by position$$,
  $$values ('00000000-0000-0000-0000-00000000000a/a0.jpg'::text), ('00000000-0000-0000-0000-00000000000a/a1.jpg'::text)$$, 'positions follow the given order');
select throws_ok($$select public.reorder_profile_photos(array[(select id from public.profile_photos where path = '00000000-0000-0000-0000-00000000000a/a0.jpg')])$$, '22023', null, 'reorder with missing id rejected');
select throws_ok($$select public.reorder_profile_photos(array[(select id from public.profile_photos where path = '00000000-0000-0000-0000-00000000000a/a0.jpg'), '10000000-0000-0000-0000-0000000000b0'::uuid])$$, '22023', null, 'reorder with another user''s photo rejected');
select throws_ok($$select public.reorder_profile_photos(array[(select id from public.profile_photos where path = '00000000-0000-0000-0000-00000000000a/a0.jpg'), (select id from public.profile_photos where path = '00000000-0000-0000-0000-00000000000a/a0.jpg')])$$, '22023', null, 'reorder with duplicate id rejected');

select lives_ok($$delete from public.profile_photos where path = '00000000-0000-0000-0000-00000000000a/a1.jpg'$$, 'A deletes own photo');

reset role;
select results_eq($$select position from public.profile_photos where id = '10000000-0000-0000-0000-0000000000b0'$$, $$values (0::smallint)$$, 'A could not update or delete B''s photo');

set local role anon;
select throws_ok($$select * from public.profile_photos$$, '42501', null, 'anon cannot read profile_photos');
select throws_ok($$select public.reorder_profile_photos('{}'::uuid[])$$, '42501', null, 'anon cannot call reorder_profile_photos');

select * from finish();
rollback;
