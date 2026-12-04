begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

select ok((select relrowsecurity from pg_class where oid = 'public.listings'::regclass), 'RLS enabled on listings');
select ok((select relrowsecurity from pg_class where oid = 'public.listing_photos'::regclass), 'RLS enabled on listing_photos');
select ok(not has_function_privilege('anon', 'public.reorder_listing_photos(uuid, uuid[])', 'execute'), 'anon cannot execute reorder_listing_photos');
select ok((select not prosecdef from pg_proc where oid = 'public.reorder_listing_photos(uuid, uuid[])'::regprocedure), 'reorder_listing_photos is security invoker');

-- a = onboarded seeker, b = onboarded host, c = not onboarded, e = onboarded host
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test'),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c@example.test'),
  ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e@example.test');
update public.profiles set display_name = 'x', birthdate = '1995-01-01', role = 'seeker', onboarding_done = true
 where id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set display_name = 'x', birthdate = '1990-01-01', role = 'host', onboarding_done = true
 where id in ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000e');
-- E's listing + photo, created as owner, to probe cross-user access.
insert into public.listings (id, host_id, city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('20000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000e', 'Köln', '50667', 'SRID=4326;POINT(6.96 50.94)', 400, 500, 14, '2027-01-01', 3, 'zweck_wg');
insert into public.listing_photos (id, listing_id, path, position)
  values ('30000000-0000-0000-0000-0000000000e0', '20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1/e0.jpg', 0);

set local role authenticated;

-- Role gate
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('Berlin', '10115', 'SRID=4326;POINT(13.4 52.5)', 400, 500, 14, '2027-01-01', 3, 'zweck_wg')$$, '42501', null, 'seeker cannot create a listing');
select is((select count(*)::int from public.listings), 0, 'seeker sees no listings (no cross-user read, no exact location)');
select is((select count(*)::int from public.listing_photos), 0, 'seeker sees no listing photos');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('Berlin', '10115', 'SRID=4326;POINT(13.4 52.5)', 400, 500, 14, '2027-01-01', 3, 'zweck_wg')$$, '42501', null, 'not-onboarded user cannot create a listing');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$insert into public.listings (host_id, city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('00000000-0000-0000-0000-00000000000e', 'Berlin', '10115', 'SRID=4326;POINT(13.4 52.5)', 400, 500, 14, '2027-01-01', 3, 'zweck_wg')$$, '42501', null, 'host cannot create a listing for another host');

-- Constraints
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('Berlin', '1011', 'SRID=4326;POINT(13.4 52.5)', 400, 500, 14, '2027-01-01', 3, 'zweck_wg')$$, '23514', null, '4-digit PLZ rejected');
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('Berlin', '1011a', 'SRID=4326;POINT(13.4 52.5)', 400, 500, 14, '2027-01-01', 3, 'zweck_wg')$$, '23514', null, 'non-numeric PLZ rejected');
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('Berlin', '10115', 'SRID=4326;POINT(13.4 52.5)', 500, 400, 14, '2027-01-01', 3, 'zweck_wg')$$, '23514', null, 'warm rent below cold rent rejected');
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('Berlin', '10115', 'SRID=4326;POINT(13.4 52.5)', -1, 500, 14, '2027-01-01', 3, 'zweck_wg')$$, '23514', null, 'negative rent rejected');
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('Berlin', '10115', 'SRID=4326;POINT(13.4 52.5)', 400, 500, 0, '2027-01-01', 3, 'zweck_wg')$$, '23514', null, 'room_size 0 rejected');
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, available_until, wg_size, wg_type)
  values ('Berlin', '10115', 'SRID=4326;POINT(13.4 52.5)', 400, 500, 14, '2027-01-01', '2026-12-01', 3, 'zweck_wg')$$, '23514', null, 'available_until before available_from rejected');
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('Berlin', '10115', 'SRID=4326;POINT(13.4 52.5)', 400, 500, 14, '2027-01-01', 1, 'zweck_wg')$$, '23514', null, 'wg_size 1 rejected');
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type, description)
  values ('Berlin', '10115', 'SRID=4326;POINT(13.4 52.5)', 400, 500, 14, '2027-01-01', 3, 'zweck_wg', repeat('x', 2001))$$, '23514', null, 'description over 2000 chars rejected');
select throws_ok($$insert into public.listings (city, plz, location, rent_cold, rent_warm, room_size, available_from, wg_size, wg_type)
  values ('Berlin', '10115', null, 400, 500, 14, '2027-01-01', 3, 'zweck_wg')$$, '23502', null, 'location required');

-- Happy path
select lives_ok($$insert into public.listings (city, district, plz, location, rent_cold, rent_warm, room_size, furnished, available_from, available_until, wg_size, wg_type, anmeldung, description)
  values ('Berlin', 'Mitte', '10115', 'SRID=4326;POINT(13.4 52.5)', 450, 560, 16.5, true, '2027-01-01', '2027-12-31', 3, 'studenten_wg', true, 'Nice room')$$, 'host creates a listing');
select results_eq($$select city from public.listings$$, $$values ('Berlin'::text)$$, 'host sees only own listings');
select lives_ok($$update public.listings set rent_warm = 580, is_active = false where city = 'Berlin'$$, 'host updates own listing');
select throws_ok($$update public.listings set host_id = '00000000-0000-0000-0000-00000000000e' where city = 'Berlin'$$, '42501', null, 'host_id is not updatable');
select throws_ok($$update public.listings set created_at = now()$$, '42501', null, 'created_at is not updatable');
update public.listings set rent_cold = 1 where id = '20000000-0000-0000-0000-0000000000e1';
delete from public.listings where id = '20000000-0000-0000-0000-0000000000e1';

-- Listing photos
select lives_ok($$insert into public.listing_photos (listing_id, path, position)
  select id, id::text || '/0.jpg', 0 from public.listings where city = 'Berlin'
  union all select id, id::text || '/1.jpg', 1 from public.listings where city = 'Berlin'$$, 'host adds photos to own listing');
select throws_ok($$insert into public.listing_photos (listing_id, path, position) values
  ('20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1/x.jpg', 1)$$, '42501', null, 'host cannot add photos to another host''s listing');
select throws_ok($$insert into public.listing_photos (listing_id, path, position) values
  ((select id from public.listings where city = 'Berlin'), '20000000-0000-0000-0000-0000000000e1/x.jpg', 2)$$, '23514', null, 'path outside the listing folder rejected');
select throws_ok($$insert into public.listing_photos (listing_id, path, position) values
  ((select id from public.listings where city = 'Berlin'), (select id from public.listings where city = 'Berlin')::text || '/x.jpg', 10)$$, '23514', null, 'position > 9 rejected');
select throws_ok($$insert into public.listing_photos (listing_id, path, position) values
  ((select id from public.listings where city = 'Berlin'), (select id from public.listings where city = 'Berlin')::text || '/x.jpg', 0)$$, '23505', null, 'duplicate position rejected');
select throws_ok($$update public.listing_photos set path = (select id from public.listings where city = 'Berlin')::text || '/z.jpg'$$, '42501', null, 'path is not updatable');
select throws_ok($$update public.listing_photos set listing_id = '20000000-0000-0000-0000-0000000000e1'$$, '42501', null, 'listing_id is not updatable');
select is((select count(*)::int from public.listing_photos), 2, 'host sees only own listing photos');
update public.listing_photos set position = 5 where id = '30000000-0000-0000-0000-0000000000e0';
delete from public.listing_photos where id = '30000000-0000-0000-0000-0000000000e0';

select lives_ok($$select public.reorder_listing_photos((select id from public.listings where city = 'Berlin'), array[(select id from public.listing_photos where path like '%/1.jpg'), (select id from public.listing_photos where path like '%/0.jpg')])$$, 'reorder own listing photos');
select results_eq($$select right(path, 5) from public.listing_photos order by position$$,
  $$values ('1.jpg'::text), ('0.jpg'::text)$$, 'positions follow the given order');
select throws_ok($$select public.reorder_listing_photos('20000000-0000-0000-0000-0000000000e1', array['30000000-0000-0000-0000-0000000000e0']::uuid[])$$, '22023', null, 'cannot reorder another host''s listing photos');
select throws_ok($$select public.reorder_listing_photos((select id from public.listings where city = 'Berlin'), array[(select id from public.listing_photos where position = 0)])$$, '22023', null, 'reorder with missing id rejected');

reset role;
select results_eq($$select l.rent_cold, p.position from public.listings l join public.listing_photos p on p.listing_id = l.id where l.id = '20000000-0000-0000-0000-0000000000e1'$$,
  $$values (400, 0::smallint)$$, 'B could not update or delete E''s listing or photo');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok($$delete from public.listings where city = 'Berlin'$$, 'host deletes own listing');
reset role;
select is((select count(*)::int from public.listing_photos where path not like '20000000-0000-0000-0000-0000000000e1/%'), 0, 'photos cascade with the listing');

set local role anon;
select throws_ok($$select * from public.listings$$, '42501', null, 'anon cannot read listings');
select throws_ok($$select * from public.listing_photos$$, '42501', null, 'anon cannot read listing_photos');

select * from finish();
rollback;
