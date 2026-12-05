-- Storage buckets and RLS policies for profile and listing photos (#26).
-- Object names use the same path convention as the metadata rows
-- (profile_photos.path / listing_photos.path): `<owner id>/<file>`, owner id
-- being the profile id in `profile-photos` and the listing id in
-- `listing-photos`. Both buckets are private; `anon` keeps its existing "no
-- access" (storage.objects/buckets already grant it table privileges by
-- default, RLS blocks everything until a policy allows it, and we add none
-- for anon).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('profile-photos', 'profile-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('listing-photos', 'listing-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Parses the first path segment as a uuid, or returns null if it isn't one,
-- so a malformed/foreign object name fails a policy check (default deny)
-- instead of raising inside it.
create function private.safe_uuid(p_text text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_text::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

revoke all on function private.safe_uuid(text) from public, anon;
grant execute on function private.safe_uuid(text) to authenticated;

-- Blocks only, both directions. Deliberately NOT private.is_hidden_pair:
-- that one also counts swipes and matches, because it decides what belongs
-- in the discovery feed, not who may still see a photo. A match must keep
-- seeing the other person's photos (chat), and swipe history is not a
-- privacy boundary, so only an actual block may gate a storage read here.
-- Security definer: the blocked user cannot see the blocker's row in
-- `blocks` (RLS: blocker-only), so this must bypass that to be symmetrical.
create function private.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks b
     where (b.blocker_id = p_a and b.blocked_id = p_b)
        or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

revoke all on function private.is_blocked_pair(uuid, uuid) from public, anon;
grant execute on function private.is_blocked_pair(uuid, uuid) to authenticated;

-- The host of a listing, bypassing listings RLS (owner-only select), so a
-- storage policy can resolve who owns a `listing-photos` folder without the
-- caller needing row access to that listing.
create function private.listing_host(p_listing_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select host_id from public.listings where id = p_listing_id;
$$;

revoke all on function private.listing_host(uuid) from public, anon;
grant execute on function private.listing_host(uuid) to authenticated;

-- profile-photos: object name must be `<profile_id>/<file>`, same file name
-- rules as profile_photos.path. Owner writes; owner, or anyone not blocked
-- with the owner, reads.
create policy "profile_photos_objects_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'profile-photos'
    and private.safe_uuid((storage.foldername(name))[1]) is not null
    and (
      private.safe_uuid((storage.foldername(name))[1]) = (select auth.uid())
      or not private.is_blocked_pair((select auth.uid()), private.safe_uuid((storage.foldername(name))[1]))
    )
  );

create policy "profile_photos_objects_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'profile-photos'
    and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$'
    and name !~ '\.\.'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "profile_photos_objects_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "profile_photos_objects_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- listing-photos: object name must be `<listing_id>/<file>`. Ownership goes
-- through the parent listing's host_id (private.listing_host), matching how
-- the listing_photos table itself checks ownership through its listing.
create policy "listing_photos_objects_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'listing-photos'
    and private.listing_host(private.safe_uuid((storage.foldername(name))[1])) is not null
    and (
      private.listing_host(private.safe_uuid((storage.foldername(name))[1])) = (select auth.uid())
      or not private.is_blocked_pair(
        (select auth.uid()),
        private.listing_host(private.safe_uuid((storage.foldername(name))[1]))
      )
    )
  );

create policy "listing_photos_objects_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'listing-photos'
    and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$'
    and name !~ '\.\.'
    and private.listing_host(private.safe_uuid((storage.foldername(name))[1])) = (select auth.uid())
  );

create policy "listing_photos_objects_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'listing-photos' and private.listing_host(private.safe_uuid((storage.foldername(name))[1])) = (select auth.uid()))
  with check (bucket_id = 'listing-photos' and private.listing_host(private.safe_uuid((storage.foldername(name))[1])) = (select auth.uid()));

create policy "listing_photos_objects_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-photos' and private.listing_host(private.safe_uuid((storage.foldername(name))[1])) = (select auth.uid()));
