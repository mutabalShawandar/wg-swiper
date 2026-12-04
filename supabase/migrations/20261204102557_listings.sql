-- Room listings owned by hosts, plus their photo paths. `location` is the
-- exact flat position and is owner-only; discovery (P2) must expose only
-- city/district/plz and a rounded distance, never the point.

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  city text not null check (char_length(btrim(city)) between 1 and 80),
  district text check (district is null or char_length(btrim(district)) between 1 and 80),
  plz text not null check (plz ~ '^[0-9]{5}$'),
  location extensions.geography(point, 4326) not null,
  rent_cold integer not null check (rent_cold between 0 and 10000),
  rent_warm integer not null check (rent_warm between 0 and 10000),
  room_size numeric(5, 1) not null check (room_size > 0 and room_size <= 200),
  furnished boolean not null default false,
  available_from date not null,
  -- null = unbefristet
  available_until date,
  -- total residents including the new flatmate
  wg_size smallint not null check (wg_size between 2 and 20),
  wg_type public.wg_type not null,
  anmeldung boolean not null default false,
  description text check (description is null or char_length(description) <= 2000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint listings_rent_order check (rent_warm >= rent_cold),
  constraint listings_dates_order check (available_until is null or available_until > available_from)
);

create index listings_host_id_idx on public.listings (host_id);

create trigger listings_set_updated_at
  before update on public.listings
  for each row execute function public.set_updated_at();

alter table public.listings enable row level security;

revoke all on public.listings from anon, authenticated;
grant select, delete on public.listings to authenticated;
grant insert (host_id, city, district, plz, location, rent_cold, rent_warm, room_size, furnished,
              available_from, available_until, wg_size, wg_type, anmeldung, description, is_active)
  on public.listings to authenticated;
grant update (city, district, plz, location, rent_cold, rent_warm, room_size, furnished,
              available_from, available_until, wg_size, wg_type, anmeldung, description, is_active)
  on public.listings to authenticated;

create policy "listings_select_own" on public.listings
  for select to authenticated
  using ((select auth.uid()) = host_id);

-- Only onboarded hosts create listings (role is locked at onboarding).
create policy "listings_insert_own_host" on public.listings
  for insert to authenticated
  with check ((select auth.uid()) = host_id and (select private.is_onboarded_as('host')));

create policy "listings_update_own_host" on public.listings
  for update to authenticated
  using ((select auth.uid()) = host_id)
  with check ((select auth.uid()) = host_id and (select private.is_onboarded_as('host')));

create policy "listings_delete_own" on public.listings
  for delete to authenticated
  using ((select auth.uid()) = host_id);

create table public.listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  -- `<listing_id>/<file>`; same format rules as profile_photos.path.
  path text not null check (
    char_length(path) <= 200
    and path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$'
    and path !~ '\.\.'
  ),
  -- 0 = cover photo; 10 photos max per listing.
  position smallint not null check (position between 0 and 9),
  created_at timestamptz not null default now(),
  constraint listing_photos_path_owner check (split_part(path, '/', 1) = listing_id::text),
  constraint listing_photos_position_key unique (listing_id, position) deferrable,
  constraint listing_photos_path_key unique (path)
);

alter table public.listing_photos enable row level security;

revoke all on public.listing_photos from anon, authenticated;
grant select, delete on public.listing_photos to authenticated;
grant insert (listing_id, path, position) on public.listing_photos to authenticated;
grant update (position) on public.listing_photos to authenticated;

-- Ownership goes through the parent listing; listings RLS already limits the
-- subquery to the caller's own listings, and host_id is checked explicitly.
create policy "listing_photos_select_own" on public.listing_photos
  for select to authenticated
  using (exists (
    select 1 from public.listings l
     where l.id = listing_id and l.host_id = (select auth.uid())
  ));

create policy "listing_photos_insert_own" on public.listing_photos
  for insert to authenticated
  with check (exists (
    select 1 from public.listings l
     where l.id = listing_id and l.host_id = (select auth.uid())
  ));

create policy "listing_photos_update_own" on public.listing_photos
  for update to authenticated
  using (exists (
    select 1 from public.listings l
     where l.id = listing_id and l.host_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.listings l
     where l.id = listing_id and l.host_id = (select auth.uid())
  ));

create policy "listing_photos_delete_own" on public.listing_photos
  for delete to authenticated
  using (exists (
    select 1 from public.listings l
     where l.id = listing_id and l.host_id = (select auth.uid())
  ));
