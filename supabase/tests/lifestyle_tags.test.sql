begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

select ok((select relrowsecurity from pg_class where oid = 'public.lifestyle_tags'::regclass), 'RLS enabled on lifestyle_tags');
select ok((select relrowsecurity from pg_class where oid = 'public.profile_tags'::regclass), 'RLS enabled on profile_tags');
select ok(not has_table_privilege('authenticated', 'public.profile_tags', 'update'), 'no update grant on profile_tags');

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test');
insert into public.profile_tags (profile_id, tag_slug) values ('00000000-0000-0000-0000-00000000000b', 'smoker');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- Catalog: readable, not writable.
select ok((select count(*) from public.lifestyle_tags) >= 15, 'catalog is seeded and readable');
select ok((select bool_and(label_de <> '' and label_en <> '') from public.lifestyle_tags), 'every tag has DE and EN labels');
select ok(exists (select 1 from public.lifestyle_tags where slug = 'night_owl'), 'night_owl tag exists');
select throws_ok($$insert into public.lifestyle_tags (slug, category, label_de, label_en) values ('x_tag', 'habits', 'x', 'x')$$, '42501', null, 'cannot insert catalog rows');
select throws_ok($$update public.lifestyle_tags set label_en = 'x' where slug = 'smoker'$$, '42501', null, 'cannot update catalog rows');
select throws_ok($$delete from public.lifestyle_tags where slug = 'smoker'$$, '42501', null, 'cannot delete catalog rows');

-- Own tags.
select lives_ok($$insert into public.profile_tags (tag_slug) values ('night_owl')$$, 'A adds a tag (profile_id defaults to caller)');
select throws_ok($$insert into public.profile_tags (tag_slug) values ('night_owl')$$, '23505', null, 'duplicate tag rejected');
select throws_ok($$insert into public.profile_tags (tag_slug) values ('no_such_tag')$$, '23503', null, 'unknown tag rejected');
select throws_ok($$insert into public.profile_tags (profile_id, tag_slug) values ('00000000-0000-0000-0000-00000000000b', 'vegan')$$, '42501', null, 'A cannot add a tag to B');
select results_eq($$select tag_slug from public.profile_tags$$, $$values ('night_owl'::text)$$, 'A sees only own tags');
select throws_ok($$update public.profile_tags set tag_slug = 'vegan'$$, '42501', null, 'tags cannot be updated');

delete from public.profile_tags where profile_id = '00000000-0000-0000-0000-00000000000b';
select lives_ok($$delete from public.profile_tags where tag_slug = 'night_owl'$$, 'A removes own tag');
select is((select count(*)::int from public.profile_tags), 0, 'own tag removed');

reset role;
select is((select count(*)::int from public.profile_tags where profile_id = '00000000-0000-0000-0000-00000000000b'), 1, 'A could not delete B''s tag');

-- Retiring a catalog tag removes it from profiles (FK cascade).
delete from public.lifestyle_tags where slug = 'smoker';
select is((select count(*)::int from public.profile_tags where tag_slug = 'smoker'), 0, 'deleting a catalog tag cascades to profile_tags');

set local role anon;
select throws_ok($$select * from public.lifestyle_tags$$, '42501', null, 'anon cannot read the catalog');
select throws_ok($$select * from public.profile_tags$$, '42501', null, 'anon cannot read profile_tags');

select * from finish();
rollback;
