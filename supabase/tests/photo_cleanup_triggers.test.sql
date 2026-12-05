-- Deleting a profile_photos/listing_photos row removes the matching
-- storage.objects row too, directly or via cascade (profile/listing
-- deletion) (#26).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select ok(
  (select prosecdef from pg_proc where oid = 'private.cleanup_profile_photo_object()'::regprocedure),
  'cleanup_profile_photo_object is security definer');
select ok(
  (select prosecdef from pg_proc where oid = 'private.cleanup_listing_photo_object()'::regprocedure),
  'cleanup_listing_photo_object is security definer');

-- a = onboarded seeker with two profile photos; h = onboarded host with a
-- listing and a listing photo.
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e@example.test');
update public.profiles set display_name = 'x', birthdate = '1995-01-01', role = 'seeker', onboarding_done = true
 where id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set display_name = 'x', birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where id = '00000000-0000-0000-0000-00000000000e';
insert into public.listings (id, host_id, city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('20000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000e', 'Köln', '50667', 'SRID=4326;POINT(6.96 50.94)', 400, 500, 14, '2027-01-01', 3, 'zweck_wg');

insert into public.profile_photos (id, profile_id, path, position) values
  ('10000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a/0.jpg', 0),
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a/1.jpg', 1);
insert into public.listing_photos (id, listing_id, path, position) values
  ('30000000-0000-0000-0000-0000000000e0', '20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1/0.jpg', 0);

insert into storage.objects (bucket_id, name) values
  ('profile-photos', '00000000-0000-0000-0000-00000000000a/0.jpg'),
  ('profile-photos', '00000000-0000-0000-0000-00000000000a/1.jpg'),
  ('listing-photos', '20000000-0000-0000-0000-0000000000e1/0.jpg');

-- Direct delete of one photo row removes only its own storage object.
delete from public.profile_photos where id = '10000000-0000-0000-0000-0000000000a0';
select is(
  (select count(*)::int from storage.objects where bucket_id = 'profile-photos' and name = '00000000-0000-0000-0000-00000000000a/0.jpg'),
  0, 'deleting one profile photo row removes its storage object');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'profile-photos' and name = '00000000-0000-0000-0000-00000000000a/1.jpg'),
  1, 'the other profile photo''s storage object is untouched');

delete from public.listing_photos where id = '30000000-0000-0000-0000-0000000000e0';
select is(
  (select count(*)::int from storage.objects where bucket_id = 'listing-photos' and name = '20000000-0000-0000-0000-0000000000e1/0.jpg'),
  0, 'deleting a listing photo row removes its storage object');

-- Deleting the listing cascades into listing_photos; re-add one to check.
insert into public.listing_photos (id, listing_id, path, position) values
  ('30000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1/2.jpg', 1);
insert into storage.objects (bucket_id, name) values ('listing-photos', '20000000-0000-0000-0000-0000000000e1/2.jpg');
delete from public.listings where id = '20000000-0000-0000-0000-0000000000e1';
select is((select count(*)::int from public.listing_photos where listing_id = '20000000-0000-0000-0000-0000000000e1'), 0, 'listing_photos cascaded with the listing');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'listing-photos' and name = '20000000-0000-0000-0000-0000000000e1/2.jpg'),
  0, 'the cascade-deleted listing photo''s storage object is removed too');

-- Deleting the auth user cascades through profiles -> profile_photos.
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.profile_photos where profile_id = '00000000-0000-0000-0000-00000000000a'), 0, 'profile_photos cascaded with the account');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'profile-photos' and name = '00000000-0000-0000-0000-00000000000a/1.jpg'),
  0, 'the account-cascade-deleted profile photo''s storage object is removed too');

select * from finish();
rollback;
