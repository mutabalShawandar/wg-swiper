-- Security-review follow-up on #65 (geocode-city): the first cut cached only
-- positive hits, had no per-user or global call budget, and nothing stopped
-- an authenticated account from scripting unbounded Nominatim calls -- a
-- real risk of this project's egress IP getting banned under Nominatim's
-- usage policy (https://operations.osmfoundation.org/policies/nominatim/,
-- ~1 req/s, cache results). This migration adds:
--   1. Negative caching on private.geocode_cache (a "not found" result is
--      now cached too, so a repeated/unique nonsense city string only ever
--      costs Nominatim one lookup, not one per request).
--   2. private.geocode_calls: a per-user log the edge function uses to cap
--      *uncached* lookups to ~10/hour/user (cache hits never touch this).
--   3. private.geocode_throttle: a single-row table backing a global
--      reserve-a-slot pattern (advisory lock + last-call timestamp) so
--      concurrent callers still can't exceed Nominatim's ~1 req/s policy.
-- All three tables stay in `private` (never PostgREST-exposed) with RLS +
-- an explicit deny-all policy + zero grants, same pattern as the original
-- geocode_cache table.

-- 1. Negative caching: `found` distinguishes a resolved city (lat/lon set)
-- from a cached miss (lat/lon null). The CHECK keeps the two states from
-- getting out of sync with each other.
alter table private.geocode_cache
  add column found boolean not null default true;

alter table private.geocode_cache
  alter column lat drop not null,
  alter column lon drop not null;

alter table private.geocode_cache drop constraint geocode_cache_lat_check;
alter table private.geocode_cache drop constraint geocode_cache_lon_check;

alter table private.geocode_cache add constraint geocode_cache_found_shape check (
  (found and lat is not null and lon is not null and lat between -90 and 90 and lon between -180 and 180)
  or (not found and lat is null and lon is null)
);

-- 2. Per-user call budget. One row per *uncached* lookup attempt (a cache
-- hit never inserts here). The edge function deletes its own stale rows
-- (older than the 1-hour window) before counting, so this never grows
-- without bound for an account that keeps using the feature normally.
create table private.geocode_calls (
  user_id uuid not null references public.profiles (id) on delete cascade,
  called_at timestamptz not null default now()
);

create index geocode_calls_user_id_called_at_idx on private.geocode_calls (user_id, called_at);

alter table private.geocode_calls enable row level security;

revoke all on private.geocode_calls from anon, authenticated;

create policy "geocode_calls_no_client_access" on private.geocode_calls
  for all to anon, authenticated
  using (false)
  with check (false);

-- 3. Global throttle: a single fixed row holding the last time *any* caller
-- actually reached Nominatim. The edge function reserves a slot with
-- `pg_try_advisory_xact_lock` + a quick check-and-update of `last_called_at`
-- in its own short transaction (committed immediately, i.e. the lock is
-- held only for that check, not for the subsequent HTTP call to Nominatim),
-- so concurrent requests still can't exceed ~1 req/s in aggregate.
create table private.geocode_throttle (
  id boolean primary key default true check (id),
  last_called_at timestamptz
);

insert into private.geocode_throttle (id, last_called_at) values (true, null);

alter table private.geocode_throttle enable row level security;

revoke all on private.geocode_throttle from anon, authenticated;

create policy "geocode_throttle_no_client_access" on private.geocode_throttle
  for all to anon, authenticated
  using (false)
  with check (false);
