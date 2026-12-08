// Resolves a German city name to coordinates for `seeker_prefs.location`
// (issue #65: today the mobile app only ever saves a plain city string, so
// get_discovery_feed()'s radius-matching branch is dead code).
//
// Request:  POST { city: string }
// Response: 200 { lat: number, lon: number } | 200 null
//
// Deliberately never 5xx's for a geocoding miss, an upstream failure, a
// per-user rate limit, or the global throttle below -- only for a malformed
// request/missing server config -- because a seeker must always be able to
// save city-only prefs even when geocoding isn't available right now (the
// existing exact-city-string fallback keeps working either way).
//
// Auth: this project's default `verify_jwt` applies (no override in
// supabase/config.toml), so the gateway already rejects a request with no
// valid JWT at all. On top of that this handler checks the JWT's own `role`
// claim and requires `authenticated` (rejects a request carrying only the
// public anon key), so an anonymous caller who merely has the anon key
// cannot use this project's Nominatim quota -- see "Auth" note below.
//
// Abuse/quota controls (security-review follow-up, #65 PR #67): Nominatim's
// usage policy (https://operations.osmfoundation.org/policies/nominatim/)
// caps public use at ~1 req/s and asks callers to cache -- an unbounded
// client, or enough concurrent callers, could get this project's egress IP
// banned. Three layers, all server-side and all "fail open to null" rather
// than ever blocking a seeker's save:
//   1. Negative caching (`private.geocode_cache.found`): an unknown city is
//      cached as a miss too, so repeated/unique nonsense strings only ever
//      cost one real Nominatim lookup, not one per request.
//   2. Per-user budget (`private.geocode_calls`): at most
//      MAX_UNCACHED_CALLS_PER_HOUR *uncached* lookups per JWT `sub` per
//      rolling hour. Cache hits never count against this.
//   3. Global throttle (`private.geocode_throttle`): a reserve-a-slot check
//      (`pg_try_advisory_xact_lock` + a last-call timestamp, committed
//      immediately so the lock isn't held for the subsequent HTTP call)
//      keeps concurrent callers from exceeding ~1 req/s in aggregate.
//
// DB access: `private.*` lives in a schema PostgREST never exposes
// (supabase/config.toml `api.schemas`), so this function talks to Postgres
// directly via `SUPABASE_DB_URL` (one of the project's default secrets,
// present both locally and once deployed) instead of the supabase-js REST
// client.

import postgres from 'npm:postgres@3.4.4';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/** Per Nominatim's usage policy; generous enough for normal onboarding/profile-edit use. */
const MAX_UNCACHED_CALLS_PER_HOUR = 10;
/** Matches Nominatim's ~1 req/s cap. */
const THROTTLE_INTERVAL_MS = 1000;
/** Arbitrary fixed key for the global reserve-a-slot advisory lock (see reserveNominatimSlot). */
const THROTTLE_LOCK_KEY = 727_165_001;
const FETCH_TIMEOUT_MS = 5000;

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
 * the already-verified token's claims to (a) reject the public anon key specifically, so a
 * client can't burn this project's Nominatim quota without ever having signed in, and (b) get a
 * stable per-user key for the rate limit below.
 */
function jwtClaims(req: Request): { role: string | null; sub: string | null } {
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const payloadSegment = token?.split('.')[1];
  if (!payloadSegment) return { role: null, sub: null };
  try {
    const padded = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(padded)) as { role?: unknown; sub?: unknown };
    return {
      role: typeof payload.role === 'string' ? payload.role : null,
      sub: typeof payload.sub === 'string' ? payload.sub : null,
    };
  } catch {
    return { role: null, sub: null };
  }
}

type LatLon = { lat: number; lon: number };
// `ReturnType<typeof postgres>` instead of a named `postgres.Sql` import: the postgres.js type
// definitions are a moving target across versions, this works regardless of how they're shaped.
type SqlClient = ReturnType<typeof postgres>;

/** A cached miss reads back as a row with `found = false`; distinguish that from "not cached". */
type CacheLookup = { cached: true; point: LatLon | null } | { cached: false };

async function readCache(sql: SqlClient, key: string): Promise<CacheLookup> {
  const rows = await sql<{ found: boolean; lat: number | null; lon: number | null }[]>`
    select found, lat, lon from private.geocode_cache where city = ${key}
  `;
  const row = rows[0];
  if (!row) return { cached: false };
  return { cached: true, point: row.found && row.lat !== null && row.lon !== null
    ? { lat: row.lat, lon: row.lon }
    : null };
}

async function writeCache(sql: SqlClient, key: string, point: LatLon | null): Promise<void> {
  await sql`
    insert into private.geocode_cache (city, found, lat, lon, source)
    values (${key}, ${point !== null}, ${point?.lat ?? null}, ${point?.lon ?? null}, 'nominatim')
    on conflict (city) do update
      set found = excluded.found, lat = excluded.lat, lon = excluded.lon, created_at = now()
  `;
}

/**
 * Per-user budget for *uncached* lookups. Opportunistically deletes this user's own stale rows
 * (older than the rolling window) before counting, so the table never grows without bound for an
 * account that keeps using the feature normally -- no separate cron/cleanup job needed.
 */
async function withinUserRateLimit(sql: SqlClient, userId: string): Promise<boolean> {
  await sql`
    delete from private.geocode_calls
    where user_id = ${userId} and called_at <= now() - interval '1 hour'
  `;
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from private.geocode_calls where user_id = ${userId}
  `;
  if (count >= MAX_UNCACHED_CALLS_PER_HOUR) return false;
  await sql`insert into private.geocode_calls (user_id) values (${userId})`;
  return true;
}

/**
 * Reserves a global call slot for Nominatim: acquires a transaction-scoped advisory lock, checks
 * whether enough time has passed since the last reserved call, and if so stamps `last_called_at`
 * -- all committed immediately, so the lock is held only for this quick check-and-set, never for
 * the HTTP call to Nominatim that happens afterwards (outside this function). Returns whether the
 * caller may proceed.
 */
async function reserveNominatimSlot(sql: SqlClient): Promise<boolean> {
  return sql.begin(async (tx) => {
    const [{ locked }] = await tx<{ locked: boolean }[]>`
      select pg_try_advisory_xact_lock(${THROTTLE_LOCK_KEY}) as locked
    `;
    if (!locked) return false;

    const [{ last_called_at: lastCalledAt }] = await tx<{ last_called_at: string | null }[]>`
      select last_called_at from private.geocode_throttle where id = true
    `;
    if (lastCalledAt !== null && Date.now() - new Date(lastCalledAt).getTime() < THROTTLE_INTERVAL_MS) {
      return false;
    }

    await tx`update private.geocode_throttle set last_called_at = now() where id = true`;
    return true;
  });
}

/** Loose runtime check -- Nominatim's response shape isn't ours to fully trust/validate deeply. */
function isLatLonResult(value: unknown): value is { lat: string; lon: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Record<string, unknown>).lat === 'string' &&
    typeof (value as Record<string, unknown>).lon === 'string'
  );
}

/**
 * Nominatim's public API (https://nominatim.org), restricted to Germany. Usage policy
 * (https://operations.osmfoundation.org/policies/nominatim/) caps public use at ~1 req/s, asks
 * for a real User-Agent, and asks callers to cache results -- enforced by the caller of this
 * function (negative caching, per-user budget, global throttle, all above), not by this bit of
 * code. No API key exists or is needed.
 *
 * Returns `null` **only** for a genuine, confirmed "no match" (an empty result array) -- that's
 * the one case the caller caches as a negative result. Anything else that stops this function
 * from returning a point (a non-2xx status, an unexpected response shape, a timeout) throws
 * instead, so a transient Nominatim outage/rate-limit response can never get baked into the
 * cache as a false "this city doesn't exist".
 */
async function queryNominatim(city: string): Promise<LatLon | null> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('city', city);
  url.searchParams.set('countrycodes', 'de');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '1');

  const userAgent =
    Deno.env.get('GEOCODE_USER_AGENT') ?? 'wg-swiper/0.1 (+https://github.com/mutabalShawandar/wg-swiper)';

  const response = await fetch(url, {
    headers: { 'User-Agent': userAgent },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Nominatim responded ${response.status}`);

  const results: unknown = await response.json();
  if (!Array.isArray(results)) throw new Error('Nominatim response was not an array');
  if (results.length === 0) return null; // confirmed: no match for this city

  const first = results[0];
  if (!isLatLonResult(first)) throw new Error('Nominatim result missing lat/lon');

  const lat = Number(first.lat);
  const lon = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error('Nominatim result had non-numeric lat/lon');
  }
  return { lat, lon };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const { role, sub } = jwtClaims(req);
  if (role !== 'authenticated' || !sub) return json({ error: 'unauthenticated' }, 401);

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
    if (cached.cached) return json(cached.point);

    // Only an uncached lookup counts against the per-user budget and the global throttle.
    if (!(await withinUserRateLimit(sql, sub))) return json(null);
    if (!(await reserveNominatimSlot(sql))) return json(null);

    const geocoded = await queryNominatim(city);
    await writeCache(sql, cacheKey, geocoded);
    return json(geocoded);
  } catch (err) {
    // Best-effort: a seeker must still be able to save city-only prefs even if Nominatim or the
    // cache/rate-limit bookkeeping fails, so a thrown error here becomes a plain `null` result,
    // not a 5xx.
    console.error('geocode-city failed', err);
    return json(null);
  } finally {
    await sql.end({ timeout: 1 });
  }
});
