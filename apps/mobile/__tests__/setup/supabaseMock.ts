/* Shared mock of `@/lib/supabase` (wired in jest.setup.js). Tests drive auth state with
 * `emitAuth`, set the own-profile result with `setProfile`, and reset in `beforeEach`. */
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

type Listener = (event: AuthChangeEvent, session: Session | null) => void;

let listeners: Listener[] = [];
let profileResult: { data: unknown; error: unknown } = { data: null, error: null };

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
    exchangeCodeForSession: jest.fn(() => ok({})),
  };
}

type Builder = { select: jest.Mock; eq: jest.Mock; single: jest.Mock };

function createFrom() {
  return jest.fn(() => {
    const builder: Builder = {
      select: jest.fn(() => builder),
      eq: jest.fn(() => builder),
      single: jest.fn(() => Promise.resolve(profileResult)),
    };
    return builder;
  });
}

export const supabase = { auth: createAuth(), from: createFrom() };

export const supabaseModule = {
  supabase,
  supabaseUrl: 'http://127.0.0.1:54321',
  supabaseAnonKey: 'test-anon-key',
};

export function resetSupabaseMock() {
  listeners = [];
  profileResult = { data: null, error: null };
  Object.assign(supabase.auth, createAuth());
  supabase.from = createFrom();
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
