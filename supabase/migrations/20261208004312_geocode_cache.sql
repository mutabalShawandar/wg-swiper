-- Cache of Nominatim (OpenStreetMap) geocoding results for seeker-prefs city
-- lookups (issue #65), keyed by a normalized city name. Lives in `private`
-- (never exposed via PostgREST -- `api.schemas` only lists `public` and
-- `graphql_public`, see supabase/config.toml) and is additionally RLS-locked
-- with zero grants and an explicit deny-all policy, so only the edge
-- function's service-role client (which bypasses RLS entirely) can read or
-- write it. Defense in depth, consistent with "every table has RLS and
-- explicit policies" even for a table PostgREST never routes requests to.
--
-- Not FK'd to anything: a city string is looked up before it is ever saved
-- to `seeker_prefs.city`, and the same cache entry is reused across every
-- seeker who types the same city.

create table private.geocode_cache (
  -- Normalized (trimmed + lowercased) so "Köln" and "köln" share one entry.
  city text primary key check (city = lower(btrim(city)) and char_length(city) between 1 and 80),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  source text not null default 'nominatim' check (char_length(source) between 1 and 40),
  created_at timestamptz not null default now()
);

alter table private.geocode_cache enable row level security;

-- No role gets any grant at all (only `service_role`/the table owner, which
-- bypass RLS and grants both, can touch it). The policy below is belt and
-- suspenders: even if a grant were ever added by mistake, RLS still denies
-- anon/authenticated outright.
revoke all on private.geocode_cache from anon, authenticated;

create policy "geocode_cache_no_client_access" on private.geocode_cache
  for all to anon, authenticated
  using (false)
  with check (false);
