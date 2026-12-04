-- Issue #6: birthdate locked after onboarding; trigger functions not callable.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

select ok(not has_function_privilege('anon', 'public.set_updated_at()', 'execute'), 'anon cannot execute set_updated_at');
select ok(not has_function_privilege('authenticated', 'public.set_updated_at()', 'execute'), 'authenticated cannot execute set_updated_at');
select ok(not has_function_privilege('anon', 'private.lock_birthdate_after_onboarding()', 'execute'), 'anon cannot execute lock_birthdate_after_onboarding');
select ok(not has_function_privilege('authenticated', 'private.lock_birthdate_after_onboarding()', 'execute'), 'authenticated cannot execute lock_birthdate_after_onboarding');

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- Before onboarding the birthdate can be set and corrected.
select lives_ok($$update public.profiles set display_name = 'A', birthdate = '1990-01-01' where id = '00000000-0000-0000-0000-00000000000a'$$, 'birthdate settable before onboarding');
select lives_ok($$update public.profiles set birthdate = '1991-02-02' where id = '00000000-0000-0000-0000-00000000000a'$$, 'birthdate correctable before onboarding');
select lives_ok($$select public.complete_onboarding('seeker')$$, 'onboarding completes');

select throws_ok($$update public.profiles set birthdate = '1985-01-01' where id = '00000000-0000-0000-0000-00000000000a'$$, '42501', 'birthdate is locked after onboarding', 'birthdate change rejected after onboarding');
select throws_ok($$update public.profiles set birthdate = null where id = '00000000-0000-0000-0000-00000000000a'$$, '42501', null, 'birthdate cannot be cleared after onboarding');
select lives_ok($$update public.profiles set birthdate = '1991-02-02' where id = '00000000-0000-0000-0000-00000000000a'$$, 'writing the unchanged birthdate is allowed');
select lives_ok($$update public.profiles set bio = 'hi', display_name = 'Alice' where id = '00000000-0000-0000-0000-00000000000a'$$, 'other columns stay editable');
select is((select birthdate from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), '1991-02-02'::date, 'birthdate unchanged');

select * from finish();
rollback;
