#!/usr/bin/env node
// DEV ONLY. Generates a bulk dev-seed .sql file for one region from the config below, so
// supabase/seed/dev-bulk-seed-<region>.sql never has to be hand-transcribed across dozens of
// accounts. The generator is a tool, not the seed itself: re-run it to produce a new frozen
// .sql file for a new region (new UUIDs, new CITIES array), commit the output, never the live
// generation (which would break the idempotent, reviewable, fixed-UUID convention the existing
// supabase/seed/dev-accounts.sql already relies on).
//
// Usage:
//   node supabase/seed/generate-regional-seed.js > supabase/seed/dev-bulk-seed-nrw.sql
//
// To generate a *new* region's file: change REGION_SLUG and CITIES below, regenerate UUIDs
// (`node -e "for(let i=0;i<N;i++)console.log(require('crypto').randomUUID())"`, N = 2*hosts +
// 2*seekers-per-city*cities), paste them into UUIDS, and run again with a different output path.

const REGION_SLUG = 'nrw';
const PASSWORD = 'wg-swiper-local-seed-2026'; // same fixed dev-only password as dev-accounts.sql

// 40 fixed v4 UUIDs (node crypto.randomUUID()), consumed in order below. Fixed (not generated at
// apply time) so the script's output is deterministic and every insert can be ON CONFLICT DO
// NOTHING, matching the existing dev-accounts.sql convention.
const UUIDS = [
  '4c7d4c83-a23a-4163-915c-dc9a95d52618', '542fa435-7f61-4e81-97c5-41142703ad74',
  'ebf9f708-074c-4886-9b65-bd1835d04a5e', '96f86316-62b9-407a-84f5-7a3c4f0544ea',
  '264d1797-c615-4700-8ad1-512d6afb6d18', 'c377fce7-cede-4688-b935-62c1bd91388a',
  '5679b04a-c549-45ca-86af-18b358e07cc3', 'd0528a3b-e6d4-4af4-9a52-2868e1e5301e',
  '9d837390-0f41-46c6-a0eb-94676307f148', '3ea5f351-a8b5-425b-bb0c-c9b75cb8c0c4',
  'd1e9fecd-b09c-40b9-8be0-79dc07dd331b', '4ecf361c-f811-489c-9a88-d50e291ad522',
  '6d6ba79c-f267-4e2d-af2b-135af9b6bfff', 'c5fb843c-b0f1-4f77-b42b-e98ba6e64b10',
  '86774184-ea1b-41fb-8278-3ec2b8d195cc', '963f66f6-670a-40f1-9166-97ca8d7daf61',
  '0e724435-af04-40d3-b102-a760ce49228d', '70236db7-5dfc-4dd9-8443-fbd83d89267d',
  'f4bdc749-b658-4ba1-9eee-4376aa52ad79', 'b8ea4a9d-ebd2-4bff-a4d4-7724df17e3ba',
  '9066bd38-5861-48ec-b3eb-c0e896d2ae5f', '275be729-8f17-48bd-9529-59ccf8ab845e',
  '8aa4aa18-d0f8-4660-8fe9-62c5b2b84085', '989bc1e9-624f-4159-afe7-ff85f58e783f',
  '2de72037-ec79-4d43-92ff-4c7538766857', '95d526a1-a0d3-41e2-beae-2b3e29690b86',
  '961b42ea-453f-4076-af4a-7b8b2873ae0f', 'b4327f33-9409-46ca-810e-89cf0d6d318d',
  '37667216-2ce4-4241-b9db-c52b99bbe0eb', '3a99c693-0691-479c-8497-a2282acde124',
  'af89e30b-0395-489f-b764-2be7b6b39595', '7ce3166a-d460-44a0-ab28-e812063f681a',
  'b502d11b-738e-44ea-af19-175f5e8d8919', 'd1d78cd8-039a-4047-934a-a20abcace55b',
  '755af43d-a6b0-46b4-b97e-743a9181a343', '4a7c7b68-097c-48d4-845b-aa7e86055feb',
  '9710bd10-f8f8-487a-845a-f7cf693506f7', 'e68c218e-3968-49f3-a8eb-e09b91283f27',
  '2544634d-2442-43cb-9d5e-c9dc70c71cee', '6c659b73-ddb2-4287-901b-12f1a6b7d966',
];
let uuidIdx = 0;
const nextUuid = () => UUIDS[uuidIdx++];

const TAGS = [
  'non_smoker', 'smoker', 'has_pets', 'pet_friendly', 'very_tidy', 'relaxed_tidiness',
  'cleaning_plan', 'night_owl', 'early_bird', 'home_office', 'cooking_together', 'wg_events',
  'quiet', 'parties', 'vegetarian', 'vegan',
];
// Deterministic varied tag picks (2-3 each), indexed by a running counter across all profiles.
let tagCursor = 0;
function pickTags(n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(TAGS[(tagCursor + i * 5) % TAGS.length]);
  tagCursor += 3;
  return [...new Set(out)];
}

const WG_TYPES = ['zweck_wg', 'studenten_wg', 'berufstaetigen_wg', 'azubi_wg', 'gemischte_wg'];

// 10 North Rhine-Westphalia cities, real districts/PLZ/approximate centre coordinates.
const CITIES = [
  { city: 'Köln', district: 'Ehrenfeld', plz: '50823', lat: 50.9558, lon: 6.9304,
    rentCold: 480, rentWarm: 610, roomSize: 18, wgSize: 3, furnished: true, anmeldung: true,
    availableFrom: '2027-01-01',
    host: { name: 'Anna Keller', dob: '1990-03-14',
      bio: 'Vermiete ein helles Zimmer in ruhiger 3er-WG nahe Ehrenfeld-Bahnhof.' },
    seekers: [
      { name: 'Lara Schmidt', dob: '1999-06-02', wgTypePref: 'studenten_wg', budgetMin: 350, budgetMax: 650, radiusKm: 15,
        bio: 'Studentin, suche WG-Zimmer in Köln, idealerweise mit Balkon.' },
      { name: 'Finn Becker', dob: '1997-11-23', wgTypePref: null, budgetMin: 300, budgetMax: 750, radiusKm: 50,
        bio: 'Flexibel bei WG-Form, Hauptsache zentrumsnah und gut angebunden.' },
    ] },
  { city: 'Düsseldorf', district: 'Flingern', plz: '40235', lat: 51.2214, lon: 6.8126,
    rentCold: 520, rentWarm: 660, roomSize: 16, wgSize: 3, furnished: false, anmeldung: true,
    availableFrom: '2027-02-01',
    host: { name: 'Max Weber', dob: '1988-07-09',
      bio: 'Unmöbliertes Zimmer in lebendiger Flingern-WG, 5 Min zu Fuß zur Kö.' },
    seekers: [
      { name: 'Mia Wolf', dob: '2001-02-18', wgTypePref: 'studenten_wg', budgetMin: 400, budgetMax: 700, radiusKm: 20,
        bio: 'Suche WG-Zimmer in Düsseldorf zum nächstmöglichen Termin.' },
      { name: 'Jonas Zimmermann', dob: '1996-09-30', wgTypePref: null, budgetMin: 350, budgetMax: 800, radiusKm: 60,
        bio: 'Offen für verschiedene WG-Typen, wichtig ist eine entspannte Atmosphäre.' },
    ] },
  { city: 'Dortmund', district: 'Kreuzviertel', plz: '44139', lat: 51.5080, lon: 7.4534,
    rentCold: 340, rentWarm: 430, roomSize: 20, wgSize: 4, furnished: true, anmeldung: true,
    availableFrom: '2027-01-15',
    host: { name: 'Sarah Hoffmann', dob: '1992-01-27',
      bio: 'Zimmer in gemütlicher 4er-WG im studentischen Kreuzviertel.' },
    seekers: [
      { name: 'Sophie Braun', dob: '2000-04-11', wgTypePref: 'berufstaetigen_wg', budgetMin: 300, budgetMax: 500, radiusKm: 15,
        bio: 'Berufstätig, suche ruhige WG in Dortmund.' },
      { name: 'Elias Krüger', dob: '1998-08-05', wgTypePref: null, budgetMin: 250, budgetMax: 550, radiusKm: 40,
        bio: 'Suche WG-Zimmer, Umzug innerhalb der nächsten drei Monate.' },
    ] },
  { city: 'Essen', district: 'Rüttenscheid', plz: '45131', lat: 51.4382, lon: 7.0010,
    rentCold: 360, rentWarm: 450, roomSize: 17, wgSize: 3, furnished: true, anmeldung: true,
    availableFrom: '2027-03-01',
    host: { name: 'Tim Brandt', dob: '1991-10-19',
      bio: 'Schönes Zimmer in beliebter 3er-WG in Rüttenscheid, nahe Grugapark.' },
    seekers: [
      { name: 'Hannah Schäfer', dob: '2002-05-21', wgTypePref: 'azubi_wg', budgetMin: 300, budgetMax: 480, radiusKm: 20,
        bio: 'Azubi, suche günstiges WG-Zimmer in Essen.' },
      { name: 'Paul Lehmann', dob: '1995-12-02', wgTypePref: null, budgetMin: 280, budgetMax: 550, radiusKm: 45,
        bio: 'Suche WG im Ruhrgebiet, Essen bevorzugt.' },
    ] },
  { city: 'Bonn', district: 'Südstadt', plz: '53113', lat: 50.7268, lon: 7.1003,
    rentCold: 430, rentWarm: 540, roomSize: 19, wgSize: 3, furnished: false, anmeldung: true,
    availableFrom: '2027-02-15',
    host: { name: 'Julia Vogel', dob: '1989-05-16',
      bio: 'WG-Zimmer in der schönen Südstadt, Altbau mit hohen Decken.' },
    seekers: [
      { name: 'Lea Huber', dob: '1999-01-09', wgTypePref: 'gemischte_wg', budgetMin: 350, budgetMax: 600, radiusKm: 20,
        bio: 'Suche gemischte WG in Bonn, gerne mit Garten.' },
      { name: 'Noah Mayer', dob: '1997-07-24', wgTypePref: null, budgetMin: 300, budgetMax: 650, radiusKm: 50,
        bio: 'Offen für alle WG-Formen, Hauptsache in Bonn oder Umgebung.' },
    ] },
  { city: 'Aachen', district: 'Burtscheid', plz: '52066', lat: 50.7626, lon: 6.0914,
    rentCold: 380, rentWarm: 470, roomSize: 15, wgSize: 2, furnished: true, anmeldung: true,
    availableFrom: '2027-01-10',
    host: { name: 'David Krause', dob: '1993-02-28',
      bio: 'Ruhiges Zimmer in 2er-WG in Burtscheid, nahe Thermalbad.' },
    seekers: [
      { name: 'Marie Köhler', dob: '2000-10-14', wgTypePref: 'studenten_wg', budgetMin: 300, budgetMax: 500, radiusKm: 15,
        bio: 'RWTH-Studentin, suche WG-Zimmer in Aachen.' },
      { name: 'Ben Fischer', dob: '1996-03-03', wgTypePref: null, budgetMin: 280, budgetMax: 550, radiusKm: 40,
        bio: 'Suche WG-Zimmer in Aachen, flexibel beim Einzugstermin.' },
    ] },
  { city: 'Münster', district: 'Kreuzviertel', plz: '48143', lat: 51.9509, lon: 7.6132,
    rentCold: 400, rentWarm: 500, roomSize: 16, wgSize: 3, furnished: false, anmeldung: true,
    availableFrom: '2027-03-15',
    host: { name: 'Katrin Lang', dob: '1987-09-11',
      bio: 'Zimmer in sympathischer WG im Kreuzviertel, fahrradfreundliche Lage.' },
    seekers: [
      { name: 'Clara Wagner', dob: '2001-06-27', wgTypePref: 'studenten_wg', budgetMin: 320, budgetMax: 550, radiusKm: 15,
        bio: 'Suche WG-Zimmer in Münster zum Sommersemester.' },
      { name: 'Felix Peters', dob: '1998-12-20', wgTypePref: null, budgetMin: 300, budgetMax: 600, radiusKm: 35,
        bio: 'Flexibel, suche WG-Zimmer in oder um Münster.' },
    ] },
  { city: 'Duisburg', district: 'Dellviertel', plz: '47051', lat: 51.4312, lon: 6.7584,
    rentCold: 320, rentWarm: 400, roomSize: 18, wgSize: 4, furnished: true, anmeldung: true,
    availableFrom: '2027-01-20',
    host: { name: 'Simon Richter', dob: '1994-04-06',
      bio: 'Großes Zimmer in 4er-WG im Dellviertel, zentral gelegen.' },
    seekers: [
      { name: 'Nina Graf', dob: '1997-02-13', wgTypePref: 'berufstaetigen_wg', budgetMin: 280, budgetMax: 450, radiusKm: 20,
        bio: 'Berufstätig, suche WG-Zimmer in Duisburg.' },
      { name: 'Tom Albrecht', dob: '2000-08-17', wgTypePref: null, budgetMin: 250, budgetMax: 480, radiusKm: 40,
        bio: 'Suche WG-Zimmer, offen für verschiedene WG-Typen.' },
    ] },
  { city: 'Bochum', district: 'Querenburg', plz: '44801', lat: 51.4486, lon: 7.2608,
    rentCold: 330, rentWarm: 420, roomSize: 14, wgSize: 3, furnished: true, anmeldung: false,
    availableFrom: '2027-02-01',
    host: { name: 'Nadine Fuchs', dob: '1990-11-30',
      bio: 'WG-Zimmer nahe Ruhr-Universität, ideal für Studierende.' },
    seekers: [
      { name: 'Laura Engel', dob: '2002-03-25', wgTypePref: 'studenten_wg', budgetMin: 280, budgetMax: 480, radiusKm: 15,
        bio: 'Erstsemester an der RUB, suche WG-Zimmer in Bochum.' },
      { name: 'Jan Busch', dob: '1999-09-08', wgTypePref: null, budgetMin: 260, budgetMax: 500, radiusKm: 35,
        bio: 'Suche WG-Zimmer in Bochum oder näherer Umgebung.' },
    ] },
  { city: 'Wuppertal', district: 'Elberfeld', plz: '42103', lat: 51.2583, lon: 7.1467,
    rentCold: 350, rentWarm: 440, roomSize: 17, wgSize: 3, furnished: false, anmeldung: true,
    availableFrom: '2027-04-01',
    host: { name: 'Philipp Horn', dob: '1986-06-21',
      bio: 'Zimmer in entspannter WG in Elberfeld, direkt an der Schwebebahn.' },
    seekers: [
      { name: 'Clara Lehmann', dob: '1998-01-05', wgTypePref: 'gemischte_wg', budgetMin: 300, budgetMax: 500, radiusKm: 15,
        bio: 'Suche gemischte WG in Wuppertal.' },
      { name: 'Tobias Hartmann', dob: '1995-10-11', wgTypePref: null, budgetMin: 280, budgetMax: 520, radiusKm: 40,
        bio: 'Suche WG-Zimmer in Wuppertal, Einzug flexibel.' },
    ] },
];

function emailSlug(name) {
  return name.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '');
}

const sqlQuote = (s) => `'${s.replace(/'/g, "''")}'`;

const users = []; // { id, email, name, dob, bio, role }
const seekerPrefs = []; // { id, city, lat, lon, radiusKm, budgetMin, budgetMax, wgType }
const listings = []; // { id, hostId, city, district, plz, lat, lon, rentCold, rentWarm, roomSize, furnished, availableFrom, wgSize, wgType, anmeldung, description }
const profileTags = []; // { profileId, slug }

for (const c of CITIES) {
  const hostId = nextUuid();
  const listingId = nextUuid();
  const hostEmail = `${emailSlug(c.host.name)}.host.${REGION_SLUG}@wg-swiper.local`;
  users.push({ id: hostId, email: hostEmail, name: c.host.name, dob: c.host.dob, bio: c.host.bio, role: 'host' });
  for (const slug of pickTags(2)) profileTags.push({ profileId: hostId, slug });
  listings.push({
    // wgType is filled in below, once every listing exists, by cycling through WG_TYPES.
    id: listingId, hostId, city: c.city, district: c.district, plz: c.plz, lat: c.lat, lon: c.lon,
    rentCold: c.rentCold, rentWarm: c.rentWarm, roomSize: c.roomSize, furnished: c.furnished,
    availableFrom: c.availableFrom, wgSize: c.wgSize, wgType: null,
    anmeldung: c.anmeldung, description: c.host.bio,
  });
  for (const s of c.seekers) {
    const seekerId = nextUuid();
    const seekerEmail = `${emailSlug(s.name)}.seeker.${REGION_SLUG}@wg-swiper.local`;
    users.push({ id: seekerId, email: seekerEmail, name: s.name, dob: s.dob, bio: s.bio, role: 'seeker' });
    for (const slug of pickTags(3)) profileTags.push({ profileId: seekerId, slug });
    seekerPrefs.push({
      id: seekerId, city: c.city, lat: c.lat, lon: c.lon, radiusKm: s.radiusKm,
      budgetMin: s.budgetMin, budgetMax: s.budgetMax,
      wgType: s.wgTypePref,
    });
  }
}

// Cycle every wg_type enum value evenly across the listings (2 cities each, for 10 cities).
listings.forEach((l, i) => { l.wgType = WG_TYPES[i % WG_TYPES.length]; });

let out = '';
out += `-- DEV ONLY, LOCAL STACK ONLY. Never run against prod.\n`;
out += `--\n`;
out += `-- GENERATED by supabase/seed/generate-regional-seed.js -- do not hand-edit; change the\n`;
out += `-- generator and re-run it instead (see that file's header for how to make a new region's\n`;
out += `-- file). Same NOT-auto-applied convention as dev-accounts.sql (several pgTAP tests count\n`;
out += `-- rows globally), same idempotent ON CONFLICT DO NOTHING inserts, same fixed dev-only\n`;
out += `-- password for every account. Run by hand, after a reset, alongside dev-accounts.sql:\n`;
out += `--\n`;
out += `--   PGPASSWORD=postgres psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/seed/dev-bulk-seed-${REGION_SLUG}.sql\n`;
out += `--\n`;
out += `-- ${CITIES.length} host+listing pairs and ${CITIES.length * 2} seeker accounts across North\n`;
out += `-- Rhine-Westphalia (${CITIES.map((c) => c.city).join(', ')}), so a fresh account doing manual\n`;
out += `-- discovery testing has real variety to swipe through instead of an empty feed after one\n`;
out += `-- or two cards (#61). Fixed, obviously-fake local-only credentials (never reuse outside this\n`;
out += `-- stack): every account's password is 'wg-swiper-local-seed-2026', same as dev-accounts.sql;\n`;
out += `-- email is '<name>.<seeker|host>.${REGION_SLUG}@wg-swiper.local'.\n`;
out += `--\n`;
out += `-- No photos: these accounts are meant to populate discovery lists and match/swipe testing,\n`;
out += `-- not to exercise the photo pipeline (dev-accounts.sql's seeker.test/host.test already cover\n`;
out += `-- that). photo_paths will be empty arrays for all of these in the discovery feed.\n\n`;

out += `insert into auth.users (\n`;
out += `  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,\n`;
out += `  confirmation_token, recovery_token, email_change_token_new, email_change,\n`;
out += `  raw_app_meta_data, raw_user_meta_data, created_at, updated_at\n`;
out += `) values\n`;
out += users.map((u) => `  ('00000000-0000-0000-0000-000000000000', '${u.id}',\n` +
  `   'authenticated', 'authenticated', '${u.email}',\n` +
  `   extensions.crypt('${PASSWORD}', extensions.gen_salt('bf')), now(),\n` +
  `   '', '', '', '',\n` +
  `   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now())`).join(',\n');
out += `\non conflict (id) do nothing;\n\n`;

out += `insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at, last_sign_in_at) values\n`;
out += users.map((u) => `  ('${u.id}', '${u.id}',\n` +
  `   '{"sub":"${u.id}","email":"${u.email}","email_verified":true}'::jsonb,\n` +
  `   'email', now(), now(), now())`).join(',\n');
out += `\non conflict (provider_id, provider) do nothing;\n\n`;

out += `-- The signup trigger already created the bare profile row for each user.\n`;
for (const u of users) {
  out += `update public.profiles\n` +
    `   set display_name = ${sqlQuote(u.name)},\n` +
    `       birthdate = '${u.dob}',\n` +
    `       bio = ${sqlQuote(u.bio)},\n` +
    `       role = '${u.role}',\n` +
    `       onboarding_done = true\n` +
    ` where id = '${u.id}';\n`;
}
out += '\n';

out += `insert into public.profile_tags (profile_id, tag_slug) values\n`;
out += profileTags.map((t) => `  ('${t.profileId}', '${t.slug}')`).join(',\n');
out += `\non conflict (profile_id, tag_slug) do nothing;\n\n`;

out += `insert into public.seeker_prefs (profile_id, city, location, radius_km, budget_min, budget_max, preferred_wg_types) values\n`;
out += seekerPrefs.map((s) => {
  const types = s.wgType ? `array['${s.wgType}']::public.wg_type[]` : `array[]::public.wg_type[]`;
  return `  ('${s.id}', ${sqlQuote(s.city)}, 'SRID=4326;POINT(${s.lon} ${s.lat})', ${s.radiusKm}, ${s.budgetMin}, ${s.budgetMax}, ${types})`;
}).join(',\n');
out += `\non conflict (profile_id) do nothing;\n\n`;

out += `insert into public.listings (\n`;
out += `  id, host_id, city, district, plz, location, rent_cold, rent_warm, room_size,\n`;
out += `  furnished, available_from, wg_size, wg_type, anmeldung, description\n`;
out += `) values\n`;
out += listings.map((l) =>
  `  ('${l.id}', '${l.hostId}', ${sqlQuote(l.city)}, ${sqlQuote(l.district)}, '${l.plz}',\n` +
  `   'SRID=4326;POINT(${l.lon} ${l.lat})', ${l.rentCold}, ${l.rentWarm}, ${l.roomSize},\n` +
  `   ${l.furnished}, '${l.availableFrom}', ${l.wgSize}, '${l.wgType}', ${l.anmeldung},\n` +
  `   ${sqlQuote(l.description)})`
).join(',\n');
out += `\non conflict (id) do nothing;\n`;

process.stdout.write(out);
