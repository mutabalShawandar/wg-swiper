-- Deleting a photo row removes its storage object too, so photos never
-- orphan in the bucket after a user replaces/removes one, or when deleting
-- a listing/profile/account cascades into listing_photos/profile_photos
-- (profile_photos/listing_photos both reference their owner with `on delete
-- cascade`, and row-level triggers still fire for cascade-deleted rows).
-- Security definer, consistent with complete_onboarding/the P2 RPCs: the
-- trigger must run regardless of which role's statement caused the delete
-- (including a plain cascade with no session role at all), and storage.objects
-- has no delete grant/RLS path open to a client outside their own folder.
--
-- Known limitation (flagged for review, not fixed here): storage.objects
-- guards direct SQL deletes (`storage.protect_delete`) precisely because a
-- raw metadata delete does not call the Storage API, so it is not guaranteed
-- to remove the underlying object bytes from the storage backend (it can
-- leave an orphaned blob). We deliberately opt in via
-- `storage.allow_delete_query` because this task asks for a SQL-only
-- security definer implementation; a follow-up (Storage API call from an
-- edge function/cron, or a reconciliation job) is needed for guaranteed
-- blob removal. What this migration does guarantee: the profile_photos/
-- listing_photos row and its storage.objects catalog row always disappear
-- together.

create function private.cleanup_profile_photo_object()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  set local storage.allow_delete_query = 'true';
  delete from storage.objects
   where bucket_id = 'profile-photos'
     and name = old.path;
  return old;
end;
$$;

revoke all on function private.cleanup_profile_photo_object() from public, anon, authenticated;

create trigger profile_photos_cleanup_object
  after delete on public.profile_photos
  for each row execute function private.cleanup_profile_photo_object();

create function private.cleanup_listing_photo_object()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  set local storage.allow_delete_query = 'true';
  delete from storage.objects
   where bucket_id = 'listing-photos'
     and name = old.path;
  return old;
end;
$$;

revoke all on function private.cleanup_listing_photo_object() from public, anon, authenticated;

create trigger listing_photos_cleanup_object
  after delete on public.listing_photos
  for each row execute function private.cleanup_listing_photo_object();
