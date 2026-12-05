-- GDPR Art. 7(1) proof of consent (issue #22): which document(s) a user consented to, which
-- version, when, and how. Written only through record_consent() (security definer, private
-- schema); clients get select on their own rows only. `legal_documents` is the single source of
-- truth for "current version" per document kind, so a future text change (new migration row)
-- automatically makes every existing user's consent stale until they re-consent.

create type public.consent_document_kind as enum ('terms', 'privacy', 'age_18_plus');
create type public.consent_method as enum ('signup_checkbox', 'reconsent_checkbox');

-- Append-only version history. Never update or delete a row: insert a new (kind, version) row
-- when text changes. "Current" version per kind = max(version); bumping it is what triggers
-- re-consent (see public.get_consent_status()).
create table public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  kind public.consent_document_kind not null,
  version integer not null check (version > 0),
  published_at timestamptz not null default now(),
  constraint legal_documents_kind_version_key unique (kind, version)
);

comment on table public.legal_documents is
  'Version history of legal documents / consent gates (terms, privacy, 18+ gate). Append-only: '
  'insert a new row to publish a new version, never edit an existing one. The actual DE/EN text '
  'lives in the mobile app (i18n), shipped together with the migration that bumps the version.';

alter table public.legal_documents enable row level security;

-- Non-sensitive metadata, but anon still gets nothing (project-wide rule): the sign-up screen
-- (unauthenticated) shows static copy; the version shown there must match the row seeded below.
revoke all on public.legal_documents from anon, authenticated;
grant select on public.legal_documents to authenticated;

create policy "legal_documents_select_authenticated" on public.legal_documents
  for select to authenticated
  using (true);

-- Seed the current (and so far only) version of each document.
insert into public.legal_documents (kind, version) values
  ('terms', 1),
  ('privacy', 1),
  ('age_18_plus', 1);

-- One row per (user, document, consent event). Append-only audit log: a re-consent after a
-- version bump inserts a new row, it never overwrites the old one, so the full history survives.
create table public.user_consents (
  id uuid primary key default gen_random_uuid(),
  -- Deliberately NOT "on delete cascade". Consent records are the evidence required by GDPR
  -- Art. 7(1) and typically must be retained for a statutory/limitation period even after the
  -- account that gave them is deleted. With the default (no ON DELETE action), Postgres refuses
  -- to delete an auth.users row while consent rows still reference it. There is no
  -- account-deletion feature yet; when one is built, it must NOT work around this by cascading
  -- or pre-deleting these rows - it must retain them (e.g. keep this table keyed on a durable
  -- user id, or move matching rows to a separate retained/anonymised archive) for as long as
  -- legally required, then run its own time-based purge once that period has passed.
  user_id uuid not null references auth.users (id),
  document_kind public.consent_document_kind not null,
  document_version integer not null check (document_version > 0),
  consented_at timestamptz not null default now(),
  method public.consent_method not null,
  constraint user_consents_known_document foreign key (document_kind, document_version)
    references public.legal_documents (kind, version)
);

comment on column public.user_consents.user_id is
  'No ON DELETE CASCADE by design: see table-level retention comment on public.user_consents.';

comment on table public.user_consents is
  'Append-only proof of consent (GDPR Art. 7(1)): which document, which version, when, and by '
  'which method. Never update or delete rows; a re-consent inserts a new row. Retain across '
  'account deletion for as long as legally required - see the user_id column comment.';

create index user_consents_user_id_idx on public.user_consents (user_id);

alter table public.user_consents enable row level security;

-- Append-only: no insert/update/delete grant to authenticated at all, not even on own rows.
-- Writes only happen through record_consent() (security definer), which validates the version
-- against legal_documents before inserting.
revoke all on public.user_consents from anon, authenticated;
grant select on public.user_consents to authenticated;

create policy "user_consents_select_own" on public.user_consents
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Privileged write path lives in `private` (not exposed by the API), matching
-- complete_onboarding/swipe/etc. `public` holds a thin security invoker wrapper.
-- Records consent to the current terms and privacy versions, plus the current age_18_plus
-- version (the 18+ checkbox has no separate text to version against; it rides on the same
-- consent event). Rejects stale versions (P0004) so a client with a cached old document version
-- can never record consent to text the user never actually saw.
create function private.record_consent(
  p_terms_version integer,
  p_privacy_version integer,
  p_method public.consent_method default 'signup_checkbox'
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_current_terms integer;
  v_current_privacy integer;
  v_current_age integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_terms_version is null or p_privacy_version is null or p_method is null then
    raise exception 'terms version, privacy version and method are required' using errcode = '22004';
  end if;

  select max(version) into v_current_terms from public.legal_documents where kind = 'terms';
  select max(version) into v_current_privacy from public.legal_documents where kind = 'privacy';
  select max(version) into v_current_age from public.legal_documents where kind = 'age_18_plus';

  if p_terms_version is distinct from v_current_terms then
    raise exception 'terms version is out of date, refresh and re-consent' using errcode = 'P0004';
  end if;
  if p_privacy_version is distinct from v_current_privacy then
    raise exception 'privacy version is out of date, refresh and re-consent' using errcode = 'P0004';
  end if;

  insert into public.user_consents (user_id, document_kind, document_version, method)
  values
    (v_uid, 'terms', p_terms_version, p_method),
    (v_uid, 'privacy', p_privacy_version, p_method),
    (v_uid, 'age_18_plus', v_current_age, p_method);
end;
$$;

revoke all on function private.record_consent(integer, integer, public.consent_method)
  from public, anon;
grant execute on function private.record_consent(integer, integer, public.consent_method)
  to authenticated;

-- API entry point: /rest/v1/rpc/record_consent
create function public.record_consent(
  p_terms_version integer,
  p_privacy_version integer,
  p_method public.consent_method default 'signup_checkbox'
)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.record_consent(p_terms_version, p_privacy_version, p_method);
$$;

revoke all on function public.record_consent(integer, integer, public.consent_method)
  from public, anon;
grant execute on function public.record_consent(integer, integer, public.consent_method)
  to authenticated;

-- Read-only: both tables it reads already scope to the caller (legal_documents is readable by
-- any authenticated user, user_consents by RLS), so this is security invoker, not definer.
-- `needs_consent` is true when the current version is missing or higher than what the caller
-- last consented to for that kind - the single check the app guard and a version-bump re-consent
-- screen both need.
create function public.get_consent_status()
returns table (
  kind public.consent_document_kind,
  current_version integer,
  consented_version integer,
  needs_consent boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    ld.kind,
    ld.current_version,
    uc.consented_version,
    ld.current_version is distinct from uc.consented_version as needs_consent
  from (
    select l.kind, max(l.version) as current_version
      from public.legal_documents l
     group by l.kind
  ) ld
  left join (
    select c.document_kind as kind, max(c.document_version) as consented_version
      from public.user_consents c
     where c.user_id = (select auth.uid())
     group by c.document_kind
  ) uc using (kind);
$$;

revoke all on function public.get_consent_status() from public, anon;
grant execute on function public.get_consent_status() to authenticated;
