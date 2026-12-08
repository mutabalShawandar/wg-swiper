-- private.geocode_cache (issue #65): RLS + zero client access, reachable only by the
-- geocode-city edge function's service-role Postgres connection (which bypasses RLS/grants
-- entirely), never by anon/authenticated through PostgREST.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

select ok((select relrowsecurity from pg_class where oid = 'private.geocode_cache'::regclass), 'RLS enabled on geocode_cache');
select ok((select count(*)::int from pg_policy where polrelid = 'private.geocode_cache'::regclass) > 0, 'geocode_cache has at least one explicit policy');

select ok(not (has_table_privilege('anon', 'private.geocode_cache', 'select')
            or has_table_privilege('anon', 'private.geocode_cache', 'insert')
            or has_table_privilege('anon', 'private.geocode_cache', 'update')
            or has_table_privilege('anon', 'private.geocode_cache', 'delete')), 'anon has no table privileges on geocode_cache');
select ok(not (has_table_privilege('authenticated', 'private.geocode_cache', 'select')
            or has_table_privilege('authenticated', 'private.geocode_cache', 'insert')
            or has_table_privilege('authenticated', 'private.geocode_cache', 'update')
            or has_table_privilege('authenticated', 'private.geocode_cache', 'delete')), 'authenticated has no table privileges on geocode_cache');

-- `private` is never in PostgREST's exposed schema list (supabase/config.toml), so neither role
-- could reach this table over the Data API even with a grant; the checks above are defense in
-- depth for a direct Postgres connection (e.g. a future RPC or session with different grants).

-- Seed one cache-shaped row as the migration owner (bypasses RLS like the edge function's
-- service-role connection would) to exercise the table's own constraints.
insert into private.geocode_cache (city, lat, lon) values ('köln', 50.9375, 6.9603);
select is((select count(*)::int from private.geocode_cache where city = 'köln'), 1, 'owner/service-role connection can insert a cache row');
select lives_ok($$insert into private.geocode_cache (city, lat, lon, source) values ('berlin', 52.52, 13.405, 'nominatim') on conflict (city) do update set lat = excluded.lat, lon = excluded.lon$$, 'upsert-on-conflict shape used by the edge function works');

select throws_ok($$insert into private.geocode_cache (city, lat, lon) values ('Köln', 50.9375, 6.9603)$$, '23514', null, 'city must already be normalized (lowercase, trimmed)');
select throws_ok($$insert into private.geocode_cache (city, lat, lon) values ('münchen', 91, 11.58)$$, '23514', null, 'lat is bounded to [-90, 90]');
select throws_ok($$insert into private.geocode_cache (city, lat, lon) values ('münchen', 48.14, 181)$$, '23514', null, 'lon is bounded to [-180, 180]');

-- Negative caching (security-review follow-up): a "not found" result is cached too, keyed the
-- same way, so a repeated lookup of an unknown/nonsense city never re-hits Nominatim either.
select lives_ok($$insert into private.geocode_cache (city, found, lat, lon) values ('nonexistenttown', false, null, null)$$, 'a cached miss (found = false, lat/lon null) can be inserted');
select is((select found from private.geocode_cache where city = 'nonexistenttown'), false, 'the cached-miss row reads back as found = false');
select throws_ok($$insert into private.geocode_cache (city, found, lat, lon) values ('somewhere', false, 50.0, 8.0)$$, '23514', null, 'found = false requires lat/lon to both be null');
select throws_ok($$insert into private.geocode_cache (city, found, lat, lon) values ('nowhere', true, null, null)$$, '23514', null, 'found = true (the default) requires lat/lon to both be set');

-- As anon/authenticated (over PostgREST's effective privilege model): RLS denies everything,
-- same as a direct attempt would be rejected even if a grant were mistakenly added later.
set local role anon;
select throws_ok($$select * from private.geocode_cache$$, '42501', null, 'anon cannot select geocode_cache');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$select * from private.geocode_cache$$, '42501', null, 'authenticated cannot select geocode_cache');
reset role;

select * from finish();
rollback;
