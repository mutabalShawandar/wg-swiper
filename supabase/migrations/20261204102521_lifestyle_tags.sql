-- Lifestyle tag catalog (reference data) and the tags a profile picked.

create table public.lifestyle_tags (
  slug text primary key check (slug ~ '^[a-z][a-z0-9_]{1,39}$'),
  category text not null check (category in ('habits', 'household', 'social', 'diet', 'schedule')),
  label_de text not null check (char_length(label_de) between 1 and 60),
  label_en text not null check (char_length(label_en) between 1 and 60),
  sort_order smallint not null default 0
);

alter table public.lifestyle_tags enable row level security;

-- Catalog is read-only for signed-in users; it holds no personal data.
revoke all on public.lifestyle_tags from anon, authenticated;
grant select on public.lifestyle_tags to authenticated;

create policy "lifestyle_tags_select_authenticated" on public.lifestyle_tags
  for select to authenticated
  using (true);

insert into public.lifestyle_tags (slug, category, label_de, label_en, sort_order) values
  ('non_smoker',       'habits',    'Nichtraucher*in',        'Non-smoker',          10),
  ('smoker',           'habits',    'Raucher*in',             'Smoker',              20),
  ('has_pets',         'household', 'Habe Haustiere',         'Have pets',           30),
  ('pet_friendly',     'household', 'Haustiere okay',         'Pets welcome',        40),
  ('very_tidy',        'household', 'Sehr ordentlich',        'Very tidy',           50),
  ('relaxed_tidiness', 'household', 'Entspannt beim Putzen',  'Relaxed about tidying', 60),
  ('cleaning_plan',    'household', 'Putzplan',               'Cleaning rota',       70),
  ('night_owl',        'schedule',  'Nachteule',              'Night owl',           80),
  ('early_bird',       'schedule',  'Frühaufsteher*in',       'Early bird',          90),
  ('home_office',      'schedule',  'Homeoffice',             'Works from home',    100),
  ('cooking_together', 'social',    'Gemeinsam kochen',       'Cooking together',   110),
  ('wg_events',        'social',    'WG-Abende',              'Flat nights out',    120),
  ('quiet',            'social',    'Eher ruhig',             'Rather quiet',       130),
  ('parties',          'social',    'Partys okay',            'Parties okay',       140),
  ('vegetarian',       'diet',      'Vegetarisch',            'Vegetarian',         150),
  ('vegan',            'diet',      'Vegan',                  'Vegan',              160);

create table public.profile_tags (
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tag_slug text not null references public.lifestyle_tags (slug) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, tag_slug)
);

-- FK lookups from the catalog side (and future "who has tag X" queries).
create index profile_tags_tag_slug_idx on public.profile_tags (tag_slug);

alter table public.profile_tags enable row level security;

-- Add/remove only; there is nothing to update on a (profile, tag) pair.
revoke all on public.profile_tags from anon, authenticated;
grant select, delete on public.profile_tags to authenticated;
grant insert (profile_id, tag_slug) on public.profile_tags to authenticated;

create policy "profile_tags_select_own" on public.profile_tags
  for select to authenticated
  using ((select auth.uid()) = profile_id);

create policy "profile_tags_insert_own" on public.profile_tags
  for insert to authenticated
  with check ((select auth.uid()) = profile_id);

create policy "profile_tags_delete_own" on public.profile_tags
  for delete to authenticated
  using ((select auth.uid()) = profile_id);
