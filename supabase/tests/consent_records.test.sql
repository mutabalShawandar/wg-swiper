begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

-- Schema
select ok((select relrowsecurity from pg_class where oid = 'public.legal_documents'::regclass), 'RLS enabled on legal_documents');
select ok((select relrowsecurity from pg_class where oid = 'public.user_consents'::regclass), 'RLS enabled on user_consents');
select ok(not (has_table_privilege('authenticated', 'public.legal_documents', 'insert')
            or has_table_privilege('authenticated', 'public.legal_documents', 'update')
            or has_table_privilege('authenticated', 'public.legal_documents', 'delete')), 'authenticated has no write grant on legal_documents');
select ok(not (has_table_privilege('authenticated', 'public.user_consents', 'insert')
            or has_table_privilege('authenticated', 'public.user_consents', 'update')
            or has_table_privilege('authenticated', 'public.user_consents', 'delete')), 'authenticated has no write grant on user_consents (append-only, RPC only)');
select ok(not has_function_privilege('anon', 'public.record_consent(integer, integer, public.consent_method)', 'execute'), 'anon cannot execute record_consent');
select ok(not has_function_privilege('anon', 'private.record_consent(integer, integer, public.consent_method)', 'execute'), 'anon cannot execute private.record_consent');
select ok(not has_function_privilege('anon', 'public.get_consent_status()', 'execute'), 'anon cannot execute get_consent_status');
select ok((select not prosecdef from pg_proc where oid = 'public.record_consent(integer, integer, public.consent_method)'::regprocedure), 'exposed record_consent is security invoker');
select ok((select not prosecdef from pg_proc where oid = 'public.get_consent_status()'::regprocedure), 'get_consent_status is security invoker (reads are already RLS-scoped)');

-- Seeded current versions: terms, privacy, age_18_plus all at version 1.
select is((select count(*)::int from public.legal_documents), 3, 'three document kinds seeded');
select is((select version from public.legal_documents where kind = 'terms'), 1, 'terms starts at version 1');

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- Before any consent: all three kinds need consent, nothing recorded yet.
select is((select count(*)::int from public.get_consent_status() where needs_consent), 3, 'all three kinds need consent before sign-up');
select is((select count(*)::int from public.get_consent_status() where consented_version is not null), 0, 'nothing recorded yet');

select throws_ok($$insert into public.user_consents (user_id, document_kind, document_version, method) values (auth.uid(), 'terms', 1, 'signup_checkbox')$$, '42501', null, 'cannot insert consent rows directly, only via record_consent');

-- A client sending a stale version (e.g. cached old copy) is rejected outright.
select throws_ok($$select public.record_consent(99, 1, 'signup_checkbox')$$, 'P0004', null, 'consenting to an unknown/stale terms version is rejected');
select throws_ok($$select public.record_consent(1, 99, 'signup_checkbox')$$, 'P0004', null, 'consenting to an unknown/stale privacy version is rejected');

-- Recording consent at sign-up.
select lives_ok($$select public.record_consent(1, 1, 'signup_checkbox')$$, 'A records consent to the current versions at sign-up');
select is((select count(*)::int from public.get_consent_status() where needs_consent), 0, 'no kind needs consent after recording all three');
select is((select count(*)::int from public.user_consents where user_id = '00000000-0000-0000-0000-00000000000a'), 3, 'one row per document kind (terms, privacy, age_18_plus)');
select ok((select bool_and(method = 'signup_checkbox') from public.user_consents where user_id = '00000000-0000-0000-0000-00000000000a'), 'method recorded as signup_checkbox');

-- A only ever sees their own consent rows.
select is((select count(*)::int from public.user_consents where user_id = '00000000-0000-0000-0000-00000000000b'), 0, 'A cannot see B''s consent rows (none inserted, RLS would hide them anyway)');

reset role;

-- Publishing a new terms version (as the migration owner, not the app) makes it stale for
-- everyone who already consented, without touching their history.
insert into public.legal_documents (kind, version) values ('terms', 2);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is((select count(*)::int from public.get_consent_status() where needs_consent), 1, 'bumping the terms version alone flips only terms back to needs_consent');
select is((select kind from public.get_consent_status() where needs_consent), 'terms', 'terms is the kind that needs re-consent');
select throws_ok($$select public.record_consent(1, 1, 'reconsent_checkbox')$$, 'P0004', null, 'consenting to the now-old terms version 1 is rejected');

select lives_ok($$select public.record_consent(2, 1, 'reconsent_checkbox')$$, 'A re-consents to the new terms version');
select is((select count(*)::int from public.get_consent_status() where needs_consent), 0, 'fully consented again after re-consent');
select is((select count(*)::int from public.user_consents where user_id = '00000000-0000-0000-0000-00000000000a' and document_kind = 'terms'), 2, 'history keeps both the v1 and v2 terms consent rows (append-only)');

reset role;

-- B never consented: status shows that plainly, and the retention guard applies even to B.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.get_consent_status() where needs_consent), 3, 'B (never consented) needs all three kinds');
reset role;

-- Retention across account deletion: deleting the auth.users row for A, who has consent
-- history, must fail (no ON DELETE CASCADE) rather than silently destroy GDPR evidence. There
-- is no account-deletion feature yet; this pins the guard that a future one must work around
-- deliberately (e.g. retain/archive the rows first), not bypass by weakening the FK.
select throws_ok($$delete from auth.users where id = '00000000-0000-0000-0000-00000000000a'$$, '23503', null, 'deleting a user with consent history is blocked (retention)');
-- B has no consent rows, so nothing blocks deleting B.
select lives_ok($$delete from auth.users where id = '00000000-0000-0000-0000-00000000000b'$$, 'deleting a user with no consent history still works');

set local role anon;
select throws_ok($$select * from public.legal_documents$$, '42501', null, 'anon cannot read legal_documents');
select throws_ok($$select * from public.user_consents$$, '42501', null, 'anon cannot read user_consents');
select throws_ok($$select public.record_consent(1, 1, 'signup_checkbox')$$, '42501', null, 'anon cannot execute record_consent');
select throws_ok($$select public.get_consent_status()$$, '42501', null, 'anon cannot execute get_consent_status');

select * from finish();
rollback;
