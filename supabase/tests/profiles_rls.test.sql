begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Schema-level guarantees
select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), 'RLS enabled on profiles');
select ok(not has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'), 'authenticated cannot execute handle_new_user');
select ok(not has_function_privilege('anon', 'public.handle_new_user()', 'execute'), 'anon cannot execute handle_new_user');
select ok(not has_function_privilege('anon', 'public.complete_onboarding(public.user_role)', 'execute'), 'anon cannot execute complete_onboarding');
select ok(not has_function_privilege('anon', 'private.complete_onboarding(public.user_role)', 'execute'), 'anon cannot execute private.complete_onboarding');
select ok((select not prosecdef from pg_proc where oid = 'public.complete_onboarding(public.user_role)'::regprocedure), 'exposed complete_onboarding is security invoker');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'insert'), 'authenticated has no insert grant (rows come from the signup trigger)');

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test');

select is((select count(*)::int from public.profiles), 2, 'trigger created profiles for both users');

-- updated_at trigger: backdate A's row with the trigger off, then a normal update must bump it.
alter table public.profiles disable trigger profiles_set_updated_at;
update public.profiles set updated_at = '2000-01-01' where id = '00000000-0000-0000-0000-00000000000a';
alter table public.profiles enable trigger profiles_set_updated_at;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is((select count(*)::int from public.profiles), 1, 'A sees only one row');
select is((select id from public.profiles), '00000000-0000-0000-0000-00000000000a'::uuid, 'A sees own row');

select lives_ok($$update public.profiles set display_name = 'Alice' where id = '00000000-0000-0000-0000-00000000000a'$$, 'A updates own display_name');
select ok((select updated_at > '2000-01-01' from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'updated_at bumped by trigger');

update public.profiles set display_name = 'Hacked' where id = '00000000-0000-0000-0000-00000000000b';
select is((select count(*)::int from public.profiles where display_name = 'Hacked'), 0, 'A cannot update B (no rows affected)');

select throws_ok($$update public.profiles set birthdate = current_date - interval '17 years' where id = '00000000-0000-0000-0000-00000000000a'$$, '23514', null, 'under-18 birthdate rejected');
select lives_ok($$update public.profiles set birthdate = '1990-01-01' where id = '00000000-0000-0000-0000-00000000000a'$$, 'adult birthdate accepted');

-- Column-level grants: role, onboarding_done and timestamps are not client-writable.
select throws_ok($$update public.profiles set role = 'host' where id = '00000000-0000-0000-0000-00000000000a'$$, '42501', null, 'A cannot set role directly');
select throws_ok($$update public.profiles set onboarding_done = true where id = '00000000-0000-0000-0000-00000000000a'$$, '42501', null, 'A cannot set onboarding_done directly');
select throws_ok($$update public.profiles set created_at = now() where id = '00000000-0000-0000-0000-00000000000a'$$, '42501', null, 'A cannot set created_at');

select throws_ok($$insert into public.profiles (id) values ('00000000-0000-0000-0000-00000000000b')$$, '42501', null, 'A cannot insert a row');
select throws_ok($$delete from public.profiles where id = '00000000-0000-0000-0000-00000000000a'$$, '42501', null, 'client delete denied');

-- complete_onboarding: B has no birthdate or name yet, so the table check rejects it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$select public.complete_onboarding('host')$$, '23514', null, 'onboarding without birthdate/name rejected');

-- A has both, so onboarding succeeds once and then locks the role.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$select public.complete_onboarding('host')$$, 'A completes onboarding as host');
select ok((select role = 'host' and onboarding_done from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'role and onboarding_done set');
select throws_ok($$select public.complete_onboarding('seeker')$$, 'P0001', null, 'role cannot be changed after onboarding');

reset role;
set local role anon;
select throws_ok($$select * from public.profiles$$, '42501', null, 'anon cannot read profiles');
select throws_ok($$update public.profiles set display_name = 'x'$$, '42501', null, 'anon cannot update profiles');

select * from finish();
rollback;
