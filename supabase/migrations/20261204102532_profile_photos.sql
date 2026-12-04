-- Profile photos: storage object paths only (buckets and storage policies
-- arrive in P3). The path must start with the owner's id so a row can never
-- point into another user's folder, and has no `..` or leading slash.

create table public.profile_photos (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  path text not null check (
    char_length(path) <= 200
    and path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$'
    and path !~ '\.\.'
  ),
  -- 0 = main photo; 6 photos max per profile.
  position smallint not null check (position between 0 and 5),
  created_at timestamptz not null default now(),
  constraint profile_photos_path_owner check (split_part(path, '/', 1) = profile_id::text),
  -- Deferrable (checked at statement end) so one UPDATE can swap positions.
  constraint profile_photos_position_key unique (profile_id, position) deferrable,
  constraint profile_photos_path_key unique (path)
);

alter table public.profile_photos enable row level security;

-- Path and owner are fixed once inserted (delete + insert to replace a photo);
-- only the position can be changed.
revoke all on public.profile_photos from anon, authenticated;
grant select, delete on public.profile_photos to authenticated;
grant insert (profile_id, path, position) on public.profile_photos to authenticated;
grant update (position) on public.profile_photos to authenticated;

create policy "profile_photos_select_own" on public.profile_photos
  for select to authenticated
  using ((select auth.uid()) = profile_id);

create policy "profile_photos_insert_own" on public.profile_photos
  for insert to authenticated
  with check ((select auth.uid()) = profile_id);

create policy "profile_photos_update_own" on public.profile_photos
  for update to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy "profile_photos_delete_own" on public.profile_photos
  for delete to authenticated
  using ((select auth.uid()) = profile_id);
