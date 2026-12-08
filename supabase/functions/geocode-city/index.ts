// Resolves a German city name to coordinates for `seeker_prefs.location`
// (issue #65: today the mobile app only ever saves a plain city string, so
// get_discovery_feed()'s radius-matching branch is dead code).
//
// Request:  POST { city: string }
// Response: 200 { lat: number, lon: number } | 200 null
//
// Deliberately never 5xx's for a geocoding miss or an upstream failure --
// only for a malformed request/missing server config -- because a seeker
// must always be able to save city-only prefs even when geocoding fails
// (the existing exact-city-string fallback keeps working either way).
//
// Auth: this project's default `verify_jwt` applies (no override in
// supabase/config.toml), so the gateway already rejects a request with no
// valid JWT at all. On top of that this handler checks the JWT's own `role`
// claim and requires `authenticated` (rejects a request carrying only the
// public anon key), so an anonymous caller who merely has the anon key
// cannot use this project's Nominatim quota -- see "Auth" note below.
//
// DB access: `private.geocode_cache` lives in a schema PostgREST never
// exposes (supabase/config.toml `api.schemas`), so this function talks to
// Postgres directly via `SUPABASE_DB_URL` (one of the project's default
// secrets, present both locally and once deployed) instead of the
// supabase-js REST client.

import postgres from 'npm:postgres@3.4.4';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

/** Mirrors the mobile `citySchema` (1-80 chars, trimmed) so both sides agree on what's valid. */
function normalizeCity(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 1 || trimmed.length > 80) return null;
  return trimmed;
}

/**
 * The edge gateway already verified the JWT's signature (default `verify_jwt`); this only reads
 * the already-verified token's `role` claim to reject the public anon key specifically, so a
 * client can't burn this project's Nominatim quota without ever having signed in.
 */
function jwtRole(req: Request): string | null {
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const payloadSegment = token?.split('.')[1];
  if (!payloadSegment) return null;
  try {
    const padded = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(padded)) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

type LatLon = { lat: number; lon: number };
// `ReturnType<typeof postgres>` instead of a named `postgres.Sql` import: the postgres.js type
// definitions are a moving target across versions, this works regardless of how they're shaped.
type SqlClient = ReturnType<typeof postgres>;

async function readCache(sql: SqlClient, key: string): Promise<LatLon | null> {
  const rows = await sql<{ lat: number; lon: number }[]>`
    select lat, lon from private.geocode_cache where city = ${key}
  `;
  return rows[0] ? { lat: rows[0].lat, lon: rows[0].lon } : null;
}

async function writeCache(sql: SqlClient, key: string, point: LatLon): Promise<void> {
  await sql`
    insert into private.geocode_cache (city, lat, lon, source)
    values (${key}, ${point.lat}, ${point.lon}, 'nominatim')
    on conflict (city) do update set lat = excluded.lat, lon = excluded.lon, created_at = now()
  `;
}

/**
 * Nominatim's public API (https://nominatim.org), restricted to Germany. Usage policy
 * (https://operations.osmfoundation.org/policies/nominatim/) caps public use at ~1 req/s, asks
 * for a real User-Agent, and asks callers to cache results -- the cache table above is exactly
 * that, so a repeat lookup of an already-seen city never calls out again. No API key exists or
 * is needed.
 */
async function queryNominatim(city: string): Promise<LatLon | null> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('city', city);
  url.searchParams.set('countrycodes', 'de');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '1');

  const response = await fetch(url, {
    headers: { 'User-Agent': 'wg-swiper-dev (local)' },
  });
  if (!response.ok) return null;

  const results = (await response.json()) as Array<{ lat?: string; lon?: string }>;
  const first = results[0];
  if (!first?.lat || !first?.lon) return null;

  const lat = Number(first.lat);
  const lon = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (jwtRole(req) !== 'authenticated') return json({ error: 'unauthenticated' }, 401);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const city = normalizeCity((body as { city?: unknown } | null)?.city);
  if (!city) return json({ error: 'invalid_city' }, 400);
  const cacheKey = city.toLowerCase();

  const dbUrl = Deno.env.get('SUPABASE_DB_URL');
  if (!dbUrl) {
    console.error('geocode-city: SUPABASE_DB_URL is not set');
    return json({ error: 'db_unavailable' }, 500);
  }
  const sql = postgres(dbUrl, { max: 1 });

  try {
    const cached = await readCache(sql, cacheKey);
    if (cached) return json(cached);

    const geocoded = await queryNominatim(city);
    if (!geocoded) return json(null);

    await writeCache(sql, cacheKey, geocoded);
    return json(geocoded);
  } catch (err) {
    // Best-effort: a seeker must still be able to save city-only prefs even if Nominatim or the
    // cache write fails, so a thrown error here becomes a plain `null` result, not a 5xx.
    console.error('geocode-city failed', err);
    return json(null);
  } finally {
    await sql.end({ timeout: 1 });
  }
});
