-- P2 tables: swipes, matches, blocks, reports. Clients only read their own
-- rows here; every write goes through the security definer RPCs in
-- `private` (next migration), so no table has an insert/update/delete grant.

create type public.swipe_direction as enum ('like', 'pass');

create type public.report_reason as enum (
  'fake_profile',
  'inappropriate_content',
  'harassment',
  'spam',
  'scam',
  'underage',
  'other'
);

-- One row per (swiper, target). A pass may later be upgraded to a like
-- (see swipe()); a like is final.
create table public.swipes (
  swiper_id uuid not null references public.profiles (id) on delete cascade,
  target_id uuid not null references public.profiles (id) on delete cascade,
  direction public.swipe_direction not null,
  created_at timestamptz not null default now(),
  primary key (swiper_id, target_id),
  constraint swipes_no_self check (swiper_id <> target_id)
);

-- FK on target_id (cascade on account deletion).
create index swipes_target_id_idx on public.swipes (target_id);

alter table public.swipes enable row level security;

-- A user sees only the swipes they made, never who swiped on them (so nobody
-- learns who passed on them).
revoke all on public.swipes from anon, authenticated;
grant select on public.swipes to authenticated;

create policy "swipes_select_own" on public.swipes
  for select to authenticated
  using ((select auth.uid()) = swiper_id);

-- Created only by swipe() on a mutual like. The pair is stored ordered
-- (user_a < user_b) so it is unique regardless of who liked first.
-- Unmatching sets unmatched_at; the row stays so the pair can't match again.
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unmatched_at timestamptz,
  constraint matches_pair_order check (user_a < user_b),
  constraint matches_pair_key unique (user_a, user_b),
  constraint matches_unmatched_after_created check (unmatched_at is null or unmatched_at >= created_at)
);

-- matches_pair_key covers user_a; user_b needs its own index (FK + lookups).
create index matches_user_b_idx on public.matches (user_b);

alter table public.matches enable row level security;

revoke all on public.matches from anon, authenticated;
grant select on public.matches to authenticated;

create policy "matches_select_participant" on public.matches
  for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));

-- Blocks hide both users from each other and end any match. Written by
-- block()/unblock()/report_user(), because blocking also has to update
-- matches, which clients cannot write.
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_no_self check (blocker_id <> blocked_id)
);

create index blocks_blocked_id_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;

-- The blocker sees their own block list; the blocked user never learns of it.
revoke all on public.blocks from anon, authenticated;
grant select on public.blocks to authenticated;

create policy "blocks_select_own" on public.blocks
  for select to authenticated
  using ((select auth.uid()) = blocker_id);

-- Reports go to moderation. There is no moderator role yet: until there is,
-- only the reporter can read a report (moderators use the dashboard /
-- service role, which bypasses RLS).
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  reason public.report_reason not null,
  details text check (details is null or char_length(details) between 1 and 1000),
  created_at timestamptz not null default now(),
  constraint reports_no_self check (reporter_id <> reported_id)
);

create index reports_reporter_id_idx on public.reports (reporter_id);
create index reports_reported_id_idx on public.reports (reported_id);

alter table public.reports enable row level security;

revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;

create policy "reports_select_own" on public.reports
  for select to authenticated
  using ((select auth.uid()) = reporter_id);
