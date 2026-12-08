-- private.geocode_calls / private.geocode_throttle (security-review follow-up on #65): per-user
-- and global call budgets backing the geocode-city edge function's abuse limits. Same zero-grant,
-- RLS-plus-deny-all-policy pattern as private.geocode_cache -- reachable only by the edge
-- function's own direct Postgres connection, never through PostgREST.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Schema / lockdown, both tables.
select ok((select relrowsecurity from pg_class where oid = 'private.geocode_calls'::regclass), 'RLS enabled on geocode_calls');
select ok((select count(*)::int from pg_policy where polrelid = 'private.geocode_calls'::regclass) > 0, 'geocode_calls has at least one explicit policy');
select ok(not (has_table_privilege('anon', 'private.geocode_calls', 'select')
            or has_table_privilege('anon', 'private.geocode_calls', 'insert')), 'anon has no table privileges on geocode_calls');
select ok(not (has_table_privilege('authenticated', 'private.geocode_calls', 'select')
            or has_table_privilege('authenticated', 'private.geocode_calls', 'insert')), 'authenticated has no table privileges on geocode_calls');

select ok((select relrowsecurity from pg_class where oid = 'private.geocode_throttle'::regclass), 'RLS enabled on geocode_throttle');
select ok((select count(*)::int from pg_policy where polrelid = 'private.geocode_throttle'::regclass) > 0, 'geocode_throttle has at least one explicit policy');
select ok(not (has_table_privilege('anon', 'private.geocode_throttle', 'select')
            or has_table_privilege('anon', 'private.geocode_throttle', 'update')), 'anon has no table privileges on geocode_throttle');
select ok(not (has_table_privilege('authenticated', 'private.geocode_throttle', 'select')
            or has_table_privilege('authenticated', 'private.geocode_throttle', 'update')), 'authenticated has no table privileges on geocode_throttle');

-- geocode_throttle is a fixed singleton: exactly one row, seeded by the migration.
select is((select count(*)::int from private.geocode_throttle), 1, 'geocode_throttle starts with exactly one row');
select throws_ok($$insert into private.geocode_throttle (id, last_called_at) values (false, now())$$, '23514', null, 'id must be true (the CHECK pins it, alongside the PK, to a single row)');
select throws_ok($$insert into private.geocode_throttle (id, last_called_at) values (true, now())$$, '23505', null, 'a second id = true row collides with the PK -- still a singleton');
select lives_ok($$update private.geocode_throttle set last_called_at = now() where id = true$$, 'the owner/service-role connection can update the singleton row (the throttle check-and-set)');

-- geocode_calls: owner/service-role insert (what the edge function's rate-limit check does),
-- FK to profiles, and that a user's own rows disappear when their account does (cascade).
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'geo-rate-test@example.test');
-- public.profiles row is created by the signup trigger (handle_new_user) as a side effect.

select lives_ok($$insert into private.geocode_calls (user_id) values ('00000000-0000-0000-0000-00000000000c')$$, 'owner/service-role connection can log a geocode call');
select is((select count(*)::int from private.geocode_calls where user_id = '00000000-0000-0000-0000-00000000000c'), 1, 'one logged call for that user');

select lives_ok($$delete from auth.users where id = '00000000-0000-0000-0000-00000000000c'$$, 'deleting the user cascades (no retention need here, unlike consent records)');
select is((select count(*)::int from private.geocode_calls where user_id = '00000000-0000-0000-0000-00000000000c'), 0, 'geocode_calls rows are gone after the account is deleted');

select * from finish();
rollback;
