/* Shared mock of `@/lib/supabase` (wired in jest.setup.js). Tests drive auth state with
 * `emitAuth`, set the own-profile result with `setProfile`, set any other table's result with
 * `setTableResult`/`setRpcResult`, and reset in `beforeEach`. */
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

type Listener = (event: AuthChangeEvent, session: Session | null) => void;
type Result = { data: unknown; error: unknown };

/**
 * `get_consent_status()` default: fully consented, so tests that don't care about consent
 * (most of the existing auth-guard/onboarding suite) see the same `needsOnboarding`/`ready`
 * behaviour as before issue #22. Tests exercising the consent gate override this with
 * `setRpcResult('get_consent_status', { data: [...], error: null })`.
 */
const FULLY_CONSENTED = ['terms', 'privacy', 'age_18_plus'].map((kind) => ({
  kind,
  current_version: 1,
  consented_version: 1,
  needs_consent: false,
}));

let listeners: Listener[] = [];
let profileResult: Result = { data: null, error: null };
let tableResults: Record<string, Result> = {};
let rpcResults: Record<string, Result> = {
  get_consent_status: { data: FULLY_CONSENTED, error: null },
};
let storageResults: {
  upload: Result;
  remove: Result;
  createSignedUrls: Result;
} = {
  upload: { data: { path: 'mock' }, error: null },
  remove: { data: null, error: null },
  createSignedUrls: { data: [], error: null },
};
/**
 * `supabase.functions.invoke(name, ...)` results, keyed by function name. Defaults to a
 * geocoding miss (`null`, no error) so existing onboarding/profile tests that don't care about
 * geocoding (issue #65) keep saving prefs the same way they did before it existed.
 */
let functionResults: Record<string, Result> = {
  'geocode-city': { data: null, error: null },
};

const ok = <T>(data: T) => Promise.resolve({ data, error: null });

function createAuth() {
  return {
    getSession: jest.fn(() => ok({ session: null as Session | null })),
    onAuthStateChange: jest.fn((cb: Listener) => {
      listeners.push(cb);
      return {
        data: {
          subscription: {
            unsubscribe: jest.fn(() => {
              listeners = listeners.filter((l) => l !== cb);
            }),
          },
        },
      };
    }),
    startAutoRefresh: jest.fn(() => Promise.resolve()),
    stopAutoRefresh: jest.fn(() => Promise.resolve()),
    signInWithPassword: jest.fn(() => ok({})),
    signUp: jest.fn(() => ok({ session: null, user: null })),
    signOut: jest.fn(() => Promise.resolve({ error: null })),
    resetPasswordForEmail: jest.fn(() => ok({})),
    signInWithOAuth: jest.fn(() => ok({ url: 'https://auth.test/authorize' })),
    signInWithIdToken: jest.fn(() => ok({})),
    exchangeCodeForSession: jest.fn(() => ok({ session: null, user: null, redirectType: null })),
    updateUser: jest.fn(() => ok({ user: null })),
  };
}

/**
 * `profiles` defaults to the dedicated `setProfile()` result (for backward compatibility with
 * the auth-guard tests); `setTableResult('profiles', ...)` overrides it when a test needs the
 * fuller row `fetchFullProfile` selects.
 */
function resultFor(table: string): Result {
  if (table === 'profiles') return tableResults.profiles ?? profileResult;
  return tableResults[table] ?? { data: null, error: null };
}

/**
 * Minimal stand-in for PostgREST's chainable, thenable query builder. Every chain method
 * returns the same builder; awaiting it directly (as plain `insert`/`update`/`delete` calls do)
 * or calling `.single()`/`.maybeSingle()` resolves to that table's configured result.
 */
function createFrom() {
  return jest.fn((table: string) => {
    const builder: Record<string, unknown> = {};
    const chain = jest.fn(() => builder);
    builder.select = chain;
    builder.eq = chain;
    builder.in = chain;
    builder.order = chain;
    builder.insert = jest.fn(() => builder);
    builder.update = jest.fn(() => builder);
    builder.upsert = jest.fn(() => builder);
    builder.delete = jest.fn(() => builder);
    builder.single = jest.fn(() => Promise.resolve(resultFor(table)));
    builder.maybeSingle = jest.fn(() => Promise.resolve(resultFor(table)));
    builder.then = (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(resultFor(table)).then(resolve, reject);
    return builder;
  });
}

function createStorage() {
  return {
    from: jest.fn(() => ({
      upload: jest.fn(() => Promise.resolve(storageResults.upload)),
      remove: jest.fn(() => Promise.resolve(storageResults.remove)),
      createSignedUrls: jest.fn(() => Promise.resolve(storageResults.createSignedUrls)),
    })),
  };
}

function createFunctions() {
  return {
    invoke: jest.fn((name: string) =>
      Promise.resolve(functionResults[name] ?? { data: null, error: null }),
    ),
  };
}

export const supabase = {
  auth: createAuth(),
  from: createFrom(),
  rpc: jest.fn((name: string) => Promise.resolve(rpcResults[name] ?? { data: null, error: null })),
  storage: createStorage(),
  functions: createFunctions(),
};

export const supabaseModule = {
  supabase,
  supabaseUrl: 'http://127.0.0.1:54321',
  supabaseAnonKey: 'test-anon-key',
};

export function resetSupabaseMock() {
  listeners = [];
  profileResult = { data: null, error: null };
  tableResults = {};
  rpcResults = { get_consent_status: { data: FULLY_CONSENTED, error: null } };
  storageResults = {
    upload: { data: { path: 'mock' }, error: null },
    remove: { data: null, error: null },
    createSignedUrls: { data: [], error: null },
  };
  functionResults = { 'geocode-city': { data: null, error: null } };
  Object.assign(supabase.auth, createAuth());
  supabase.from = createFrom();
  supabase.rpc = jest.fn((name: string) =>
    Promise.resolve(rpcResults[name] ?? { data: null, error: null }),
  );
  supabase.storage = createStorage();
  supabase.functions = createFunctions();
}

export function emitAuth(event: AuthChangeEvent, session: Session | null) {
  for (const l of [...listeners]) l(event, session);
}

export function setProfile(profile: { onboarding_done: boolean } | Error, id = USER_ID) {
  profileResult =
    profile instanceof Error
      ? { data: null, error: profile }
      : { data: { id, onboarding_done: profile.onboarding_done }, error: null };
}

/** Any other table's result, e.g. `setTableResult('seeker_prefs', { data: null, error: null })`. */
export function setTableResult(table: string, result: Result) {
  tableResults[table] = result;
}

export function setRpcResult(name: string, result: Result) {
  rpcResults[name] = result;
}

/** `supabase.functions.invoke(name, ...)` result override, e.g. the `geocode-city` function. */
export function setFunctionResult(name: string, result: Result) {
  functionResults[name] = result;
}

type ConsentStatusOverride = {
  kind: 'terms' | 'privacy' | 'age_18_plus';
  currentVersion?: number;
  consentedVersion: number | null;
};

/** Convenience over `setRpcResult('get_consent_status', ...)` for the consent-gate tests. */
export function setConsentStatus(overrides: ConsentStatusOverride[]) {
  const data = overrides.map(({ kind, currentVersion = 1, consentedVersion }) => ({
    kind,
    current_version: currentVersion,
    consented_version: consentedVersion,
    needs_consent: consentedVersion !== currentVersion,
  }));
  rpcResults.get_consent_status = { data, error: null };
}

export const USER_ID = '00000000-0000-4000-8000-000000000001';

export function fakeSession(id = USER_ID): Session {
  return {
    access_token: 'test-access',
    refresh_token: 'test-refresh',
    expires_in: 3600,
    token_type: 'bearer',
    user: { id, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' },
  } as Session;
}
