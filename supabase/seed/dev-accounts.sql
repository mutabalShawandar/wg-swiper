-- DEV ONLY, LOCAL STACK ONLY. Never run against prod.
--
-- NOT auto-applied by `supabase db reset` / `supabase test db` (deliberately
-- not referenced from supabase/seed.sql or config.toml's [db.seed]): several
-- existing pgTAP tests count rows globally (discovery feed paging, "trigger
-- created profiles for both users", etc.), so adding permanent fixture
-- accounts there breaks them. Run this by hand, after a reset, whenever you
-- want working test accounts for manual mobile testing:
--
--   PGPASSWORD=postgres psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/seed/dev-accounts.sql
--   bash supabase/seed/upload-dev-photos.sh
--
-- (connection details from `supabase status`; adjust if yours differ.)
--
-- Two complete test accounts (#26): a seeker and a host, each onboarded with
-- a full profile, lifestyle tags and two photo rows. Fixed, obviously-fake
-- local-only credentials (never reuse outside this stack):
--   seeker.test@wg-swiper.local / host.test@wg-swiper.local
--   password (both): wg-swiper-local-seed-2026
-- pgcrypto is already enabled in the base image, so bcrypt-hashing the
-- password here needs no extra extension. Idempotent: safe to re-run without
-- a reset in between (every insert below is ON CONFLICT DO NOTHING).
--
-- Photo rows: the storage.objects catalog rows below are inserted directly
-- (bypassing the Storage API, which is fine for a superuser seed script) so
-- the metadata is consistent with profile_photos/listing_photos, but they
-- carry no real image bytes by themselves. Run upload-dev-photos.sh after
-- this script to upload real tiny placeholder JPEGs to the same paths so
-- the photos actually render for manual testing.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', '081f6002-5590-4de7-8e62-99e0a48a5ff9',
   'authenticated', 'authenticated', 'seeker.test@wg-swiper.local',
   extensions.crypt('wg-swiper-local-seed-2026', extensions.gen_salt('bf')), now(),
   '', '', '', '',
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'af475940-c1aa-4d61-acc6-f39a9e2afe3f',
   'authenticated', 'authenticated', 'host.test@wg-swiper.local',
   extensions.crypt('wg-swiper-local-seed-2026', extensions.gen_salt('bf')), now(),
   '', '', '', '',
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now())
on conflict (id) do nothing;

insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at, last_sign_in_at) values
  ('081f6002-5590-4de7-8e62-99e0a48a5ff9', '081f6002-5590-4de7-8e62-99e0a48a5ff9',
   '{"sub":"081f6002-5590-4de7-8e62-99e0a48a5ff9","email":"seeker.test@wg-swiper.local","email_verified":true}'::jsonb,
   'email', now(), now(), now()),
  ('af475940-c1aa-4d61-acc6-f39a9e2afe3f', 'af475940-c1aa-4d61-acc6-f39a9e2afe3f',
   '{"sub":"af475940-c1aa-4d61-acc6-f39a9e2afe3f","email":"host.test@wg-swiper.local","email_verified":true}'::jsonb,
   'email', now(), now(), now())
on conflict (provider_id, provider) do nothing;

-- The signup trigger already created the bare profile row for each user.
update public.profiles
   set display_name = 'Seeker Test',
       birthdate = '1996-04-12',
       bio = 'Looking for a friendly WG in Berlin, ideally close to the U-Bahn.',
       role = 'seeker',
       onboarding_done = true
 where id = '081f6002-5590-4de7-8e62-99e0a48a5ff9';

update public.profiles
   set display_name = 'Host Test',
       birthdate = '1988-09-03',
       bio = 'Renting out a sunny room in a relaxed 3-person flatshare.',
       role = 'host',
       onboarding_done = true
 where id = 'af475940-c1aa-4d61-acc6-f39a9e2afe3f';

insert into public.profile_tags (profile_id, tag_slug) values
  ('081f6002-5590-4de7-8e62-99e0a48a5ff9', 'non_smoker'),
  ('081f6002-5590-4de7-8e62-99e0a48a5ff9', 'vegetarian'),
  ('081f6002-5590-4de7-8e62-99e0a48a5ff9', 'night_owl'),
  ('af475940-c1aa-4d61-acc6-f39a9e2afe3f', 'non_smoker'),
  ('af475940-c1aa-4d61-acc6-f39a9e2afe3f', 'pet_friendly'),
  ('af475940-c1aa-4d61-acc6-f39a9e2afe3f', 'cooking_together')
on conflict (profile_id, tag_slug) do nothing;

insert into public.seeker_prefs (profile_id, city, radius_km, budget_min, budget_max, preferred_wg_types) values
  ('081f6002-5590-4de7-8e62-99e0a48a5ff9', 'Berlin', 15, 300, 700, array['studenten_wg', 'gemischte_wg']::public.wg_type[])
on conflict (profile_id) do nothing;

insert into public.listings (
  id, host_id, city, district, plz, location, rent_cold, rent_warm, room_size,
  furnished, available_from, wg_size, wg_type, anmeldung, description
) values (
  '905cadd0-cf02-4b71-b5ce-ad96c27eaf66', 'af475940-c1aa-4d61-acc6-f39a9e2afe3f',
  'Berlin', 'Friedrichshain', '10243', 'SRID=4326;POINT(13.45 52.51)',
  450, 580, 18.0, true, '2027-01-01', 3, 'gemischte_wg', true,
  'Helles Zimmer in ruhiger 3er-WG, 2 Minuten zur S-Bahn.'
)
on conflict (id) do nothing;

insert into public.profile_photos (profile_id, path, position) values
  ('081f6002-5590-4de7-8e62-99e0a48a5ff9', '081f6002-5590-4de7-8e62-99e0a48a5ff9/0.jpg', 0),
  ('081f6002-5590-4de7-8e62-99e0a48a5ff9', '081f6002-5590-4de7-8e62-99e0a48a5ff9/1.jpg', 1),
  ('af475940-c1aa-4d61-acc6-f39a9e2afe3f', 'af475940-c1aa-4d61-acc6-f39a9e2afe3f/0.jpg', 0),
  ('af475940-c1aa-4d61-acc6-f39a9e2afe3f', 'af475940-c1aa-4d61-acc6-f39a9e2afe3f/1.jpg', 1)
on conflict (path) do nothing;

insert into public.listing_photos (listing_id, path, position) values
  ('905cadd0-cf02-4b71-b5ce-ad96c27eaf66', '905cadd0-cf02-4b71-b5ce-ad96c27eaf66/0.jpg', 0),
  ('905cadd0-cf02-4b71-b5ce-ad96c27eaf66', '905cadd0-cf02-4b71-b5ce-ad96c27eaf66/1.jpg', 1)
on conflict (path) do nothing;

insert into storage.objects (bucket_id, name) values
  ('profile-photos', '081f6002-5590-4de7-8e62-99e0a48a5ff9/0.jpg'),
  ('profile-photos', '081f6002-5590-4de7-8e62-99e0a48a5ff9/1.jpg'),
  ('profile-photos', 'af475940-c1aa-4d61-acc6-f39a9e2afe3f/0.jpg'),
  ('profile-photos', 'af475940-c1aa-4d61-acc6-f39a9e2afe3f/1.jpg'),
  ('listing-photos', '905cadd0-cf02-4b71-b5ce-ad96c27eaf66/0.jpg'),
  ('listing-photos', '905cadd0-cf02-4b71-b5ce-ad96c27eaf66/1.jpg')
on conflict do nothing;

-- Mutual like + the resulting match, inserted directly (not via the `swipe()` RPC, which
-- requires an authenticated session) so the two accounts have a real match to test chat
-- with immediately, independent of whether swiping itself works yet in the client (#42).
insert into public.swipes (swiper_id, target_id, direction) values
  ('081f6002-5590-4de7-8e62-99e0a48a5ff9', 'af475940-c1aa-4d61-acc6-f39a9e2afe3f', 'like'),
  ('af475940-c1aa-4d61-acc6-f39a9e2afe3f', '081f6002-5590-4de7-8e62-99e0a48a5ff9', 'like')
on conflict (swiper_id, target_id) do nothing;

insert into public.matches (user_a, user_b) values
  ('081f6002-5590-4de7-8e62-99e0a48a5ff9', 'af475940-c1aa-4d61-acc6-f39a9e2afe3f')
on conflict (user_a, user_b) do nothing;
