-- Schema-wide guards so a future table or function can't silently skip them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- `private` is included alongside `public` from here on (issue #65 adds the first table there,
-- `private.geocode_cache`): CLAUDE.md's "every table has RLS with explicit policies" isn't
-- scoped to only the schemas PostgREST happens to expose.
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
    where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
      and c.relkind in ('r', 'p') and not c.relrowsecurity),
  null, 'every public/private table has RLS enabled');

select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
        or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))),
  null, 'anon has no table privileges in public');

select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
    where c.relnamespace = 'private'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
        or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))),
  null, 'anon has no table privileges in private');

select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
    where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace) and c.relkind in ('r', 'p')
      and not exists (select 1 from pg_policy p where p.polrelid = c.oid)),
  null, 'every public/private table has at least one policy');

-- Only the signup trigger function may be security definer in public.
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef),
  array['handle_new_user'], 'no security definer RPCs in public');

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      and (p.proconfig is null or not ('search_path=""' = any(p.proconfig)))),
  null, 'every public/private function pins search_path');

select * from finish();
rollback;
