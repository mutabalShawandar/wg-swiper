-- Storage buckets, object-path ownership and the block-gated read rule for
-- profile-photos / listing-photos (#26).
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

select ok((select not public from storage.buckets where id = 'profile-photos'), 'profile-photos bucket is private');
select ok((select not public from storage.buckets where id = 'listing-photos'), 'listing-photos bucket is private');
select ok(not has_function_privilege('anon', 'private.is_blocked_pair(uuid, uuid)', 'execute'), 'anon cannot execute is_blocked_pair');
select ok(not has_function_privilege('anon', 'private.listing_host(uuid)', 'execute'), 'anon cannot execute listing_host');

-- a, b = onboarded seekers (a blocks b); h1 = onboarded host owning a listing.
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test'),
  ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'f1@example.test');
update public.profiles set display_name = 'x', birthdate = '1995-01-01', role = 'seeker', onboarding_done = true
 where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
update public.profiles set display_name = 'x', birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where id = '00000000-0000-0000-0000-00000000000f';
insert into public.listings (id, host_id, city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('20000000-0000-0000-0000-0000000000f0', '00000000-0000-0000-0000-00000000000f', 'Köln', '50667', 'SRID=4326;POINT(6.96 50.94)', 400, 500, 14, '2027-01-01', 3, 'zweck_wg');
select private.apply_block('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

-- storage.objects blocks any direct SQL delete (storage.protect_delete)
-- regardless of RLS, precisely so only the Storage API (which sets this
-- GUC itself around its own deletion codepath) can delete rows directly;
-- our RLS delete policy is what the API relies on for per-row authorization.
-- Opt out here, for this test transaction only, to exercise that policy.
set local storage.allow_delete_query = 'true';

set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$insert into storage.objects (bucket_id, name) values ('profile-photos', '00000000-0000-0000-0000-00000000000a/0.jpg')$$, 'A uploads own profile photo');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('profile-photos', '00000000-0000-0000-0000-00000000000b/x.jpg')$$, '42501', null, 'A cannot upload into B''s profile-photos folder');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('profile-photos', '00000000-0000-0000-0000-00000000000a/../x.jpg')$$, '42501', null, 'path traversal rejected on insert');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('profile-photos', 'not-a-uuid/x.jpg')$$, '42501', null, 'non-uuid folder rejected on insert');
select lives_ok($$update storage.objects set metadata = '{"w":1}'::jsonb where bucket_id = 'profile-photos' and name = '00000000-0000-0000-0000-00000000000a/0.jpg'$$, 'A updates own profile photo object');
select is((select count(*)::int from storage.objects where bucket_id = 'profile-photos' and name = '00000000-0000-0000-0000-00000000000a/0.jpg'), 1, 'A can select own profile photo object');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok($$insert into storage.objects (bucket_id, name) values ('profile-photos', '00000000-0000-0000-0000-00000000000b/0.jpg')$$, 'B uploads own profile photo');
select is((select count(*)::int from storage.objects where bucket_id = 'profile-photos' and name = '00000000-0000-0000-0000-00000000000a/0.jpg'), 0, 'blocked B cannot see A''s profile photo');
-- Not own folder, so filtered out by USING: 0 rows affected, no error. B
-- can't even see the row (block), so verify survival as postgres (RLS off).
delete from storage.objects where bucket_id = 'profile-photos' and name = '00000000-0000-0000-0000-00000000000a/0.jpg';
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'profile-photos' and name = '00000000-0000-0000-0000-00000000000a/0.jpg'), 1, 'B''s denied delete of A''s photo did not remove it');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated"}', true);
select throws_ok($$insert into storage.objects (bucket_id, name) values ('listing-photos', '00000000-0000-0000-0000-00000000000a/0.jpg')$$, '42501', null, 'h1 cannot upload under a foreign/unknown id as a listing folder');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('listing-photos', '20000000-0000-0000-0000-0000000000f0/0.jpg')$$, 'h1 uploads a photo to own listing');
select is((select count(*)::int from storage.objects where bucket_id = 'listing-photos'), 1, 'h1 can select own listing photo object');

-- Neither A nor B is blocked with h1, so both can read h1's listing photo
-- (card photos are visible to any non-blocked viewer, like the P2 feed).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'listing-photos' and name = '20000000-0000-0000-0000-0000000000f0/0.jpg'), 1, 'A (not blocked with h1) can see h1''s listing photo');
-- Not A's own listing, so filtered out by USING: 0 rows affected, no error.
delete from storage.objects where bucket_id = 'listing-photos' and name = '20000000-0000-0000-0000-0000000000f0/0.jpg';
update storage.objects set metadata = '{"w":1}'::jsonb where bucket_id = 'listing-photos' and name = '20000000-0000-0000-0000-0000000000f0/0.jpg';
select is((select count(*)::int from storage.objects where bucket_id = 'listing-photos' and metadata is null), 1, 'A''s denied delete/update of h1''s listing photo left it untouched');

reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'listing-photos'), 1, 'h1''s listing photo object still exists');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated"}', true);
select lives_ok($$delete from storage.objects where bucket_id = 'listing-photos' and name = '20000000-0000-0000-0000-0000000000f0/0.jpg'$$, 'h1 deletes own listing photo object');
select is((select count(*)::int from storage.objects where bucket_id = 'listing-photos'), 0, 'h1''s listing photo object is gone');

-- A throwaway row inserted directly (bypassing RLS, listing-photos is now
-- empty) so the anon check below runs against a non-empty bucket.
reset role;
insert into storage.objects (bucket_id, name) values ('listing-photos', '20000000-0000-0000-0000-0000000000f0/z.jpg');

set local role anon;
-- anon already has table-level grants on storage.objects (Supabase default,
-- unlike our `public` tables, which revoke anon's grant outright): RLS with
-- no anon policy filters every row silently (0 rows, no error) for SELECT,
-- but still raises 42501 for INSERT (every inserted row needs a passing
-- WITH CHECK from some policy, or the insert itself fails).
select is((select count(*)::int from storage.objects where bucket_id = 'profile-photos'), 0, 'anon reads no profile-photos objects');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('profile-photos', 'x/y.jpg')$$, '42501', null, 'anon cannot upload profile-photos objects');
select is((select count(*)::int from storage.objects where bucket_id = 'listing-photos'), 0, 'anon reads no listing-photos objects');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('listing-photos', 'x/y.jpg')$$, '42501', null, 'anon cannot upload listing-photos objects');

select * from finish();
rollback;
