-- Chat MVP (#34): messages scoped to a match. Realtime is out of scope
-- tonight; the mobile client polls `messages_select_participant` below.
--
-- Match lifecycle recap (P2, see matches table + apply_block()): both
-- unmatch() and block()/report_user() end a match the *same* way, by setting
-- matches.unmatched_at (never deleted, never a separate "blocked" state).
-- So "is this match still open for new messages" is exactly
-- `unmatched_at is null` -- no separate blocks-table check is needed here,
-- and a block can never be detected through this table any more than it
-- already is through matches/swipes.
--
-- Read-after-unmatch: message history stays readable for both participants
-- after an unmatch (most chat apps keep history and only stop new
-- messages). P3's storage policies already set this precedent for photos
-- ("a match must keep seeing the other person's photos", comment above
-- private.is_blocked_pair in 20261205014704_storage_buckets_policies.sql);
-- for blocks there's no existing decision to the contrary either, and the
-- messages already belong to both participants, so hiding them retroactively
-- on top of this table would be a mobile-side decision, not an RLS one.
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint messages_body_length check (char_length(body) between 1 and 2000),
  constraint messages_body_not_blank check (btrim(body) <> '')
);

-- Conversation read order; also the FK index for match_id.
create index messages_match_id_created_at_idx on public.messages (match_id, created_at);
-- FK index for sender_id (cascade on account deletion).
create index messages_sender_id_idx on public.messages (sender_id);

alter table public.messages enable row level security;

-- No update/delete grants or policies: messages are immutable and
-- undeletable in this MVP (edit/delete history is a later feature).
revoke all on public.messages from anon, authenticated;
grant select on public.messages to authenticated;
grant insert (match_id, sender_id, body) on public.messages to authenticated;

-- Either participant can read the full history of their own match,
-- regardless of unmatched_at (see note above: history survives unmatch and
-- block alike).
create policy "messages_select_participant" on public.messages
  for select to authenticated
  using (
    exists (
      select 1 from public.matches m
       where m.id = messages.match_id
         and (select auth.uid()) in (m.user_a, m.user_b)
    )
  );

-- Sending requires: you are the sender, you are a participant, and the
-- match is still active (unmatched_at is null). Because unmatch() and
-- apply_block() both clear the match the same way, this one condition
-- blocks new messages after either an unmatch or a block in either
-- direction -- a stale match id never lets messaging continue.
create policy "messages_insert_participant" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.matches m
       where m.id = messages.match_id
         and m.unmatched_at is null
         and (select auth.uid()) in (m.user_a, m.user_b)
    )
  );
