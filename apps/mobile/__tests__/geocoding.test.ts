/**
 * Issue #65: `upsertSeekerPrefs` (apps/mobile/src/features/profile/api.ts) must geocode
 * `city` via the `geocode-city` Edge Function and fold a real `location`/`radius_km` into the
 * upsert payload when that resolves, but must never let a geocoding failure block saving.
 */
import type { WgType } from '@/features/profile';
import { upsertSeekerPrefs } from '@/features/profile/api';
import { GEOCODE_TIMEOUT_MS } from '@/features/profile/constants';
import { resetSupabaseMock, setFunctionResult, supabase } from './setup/supabaseMock';

type UpsertMock = jest.Mock<Promise<{ data: null; error: unknown }>, [unknown]>;

let upsertMock: UpsertMock;

/**
 * `upsertSeekerPrefs` only ever calls `.from('seeker_prefs').upsert(payload)` -- no other
 * builder method -- so a minimal stand-in that records the upsert payload is enough; the
 * shared mock's full chainable builder (see setup/supabaseMock.ts) isn't needed here.
 */
function mockSeekerPrefsFrom() {
  upsertMock = jest.fn((_payload: unknown) => Promise.resolve({ data: null, error: null }));
  (supabase.from as unknown as jest.Mock).mockImplementation(() => ({
    upsert: upsertMock,
  }));
}

const BASE_INPUT = {
  city: 'Köln',
  budgetMax: 650,
  preferredWgTypes: [] as WgType[],
  moveInFrom: '',
};

beforeEach(() => {
  resetSupabaseMock();
  mockSeekerPrefsFrom();
});

test('includes location and radius_km when geocoding resolves', async () => {
  setFunctionResult('geocode-city', { data: { lat: 50.9375, lon: 6.9603 }, error: null });

  await upsertSeekerPrefs(BASE_INPUT);

  expect(supabase.functions.invoke).toHaveBeenCalledWith('geocode-city', {
    body: { city: 'Köln' },
  });
  expect(upsertMock).toHaveBeenCalledWith(
    expect.objectContaining({
      city: 'Köln',
      location: 'SRID=4326;POINT(6.9603 50.9375)',
      radius_km: 15,
    }),
  );
});

test('clears location and omits radius_km (without throwing) on a geocoding miss', async () => {
  setFunctionResult('geocode-city', { data: null, error: null });

  await expect(upsertSeekerPrefs(BASE_INPUT)).resolves.toBeUndefined();

  const payload = upsertMock.mock.calls[0]?.[0] as Record<string, unknown>;
  expect(payload.location).toBeNull();
  expect(payload).not.toHaveProperty('radius_km');
  expect(payload.city).toBe('Köln');
});

test('clears location and omits radius_km (without throwing) when the function returns an error', async () => {
  setFunctionResult('geocode-city', { data: null, error: { message: 'network down' } });

  await expect(upsertSeekerPrefs(BASE_INPUT)).resolves.toBeUndefined();

  const payload = upsertMock.mock.calls[0]?.[0] as Record<string, unknown>;
  expect(payload.location).toBeNull();
});

test('clears location and omits radius_km (without throwing) when invoke rejects outright', async () => {
  (supabase.functions.invoke as jest.Mock).mockRejectedValueOnce(new Error('boom'));

  await expect(upsertSeekerPrefs(BASE_INPUT)).resolves.toBeUndefined();

  const payload = upsertMock.mock.calls[0]?.[0] as Record<string, unknown>;
  expect(payload.location).toBeNull();
});

test('clears location and omits radius_km (without throwing) on a malformed response shape', async () => {
  // e.g. a future contract change, or a bug upstream -- the zod schema parse throws, which must
  // be swallowed the same way a network error is.
  setFunctionResult('geocode-city', { data: { lat: 'not-a-number' }, error: null });

  await expect(upsertSeekerPrefs(BASE_INPUT)).resolves.toBeUndefined();

  const payload = upsertMock.mock.calls[0]?.[0] as Record<string, unknown>;
  expect(payload.location).toBeNull();
});

test('clears a previous city point when the new city fails to geocode', async () => {
  setFunctionResult('geocode-city', { data: { lat: 50.9375, lon: 6.9603 }, error: null });
  await upsertSeekerPrefs(BASE_INPUT);
  expect(upsertMock.mock.calls[0]?.[0]).toEqual(
    expect.objectContaining({ city: 'Köln', location: 'SRID=4326;POINT(6.9603 50.9375)' }),
  );

  setFunctionResult('geocode-city', { data: null, error: { message: 'network down' } });
  await upsertSeekerPrefs({ ...BASE_INPUT, city: 'Berlin' });

  const second = upsertMock.mock.calls[1]?.[0] as Record<string, unknown>;
  expect(second.city).toBe('Berlin');
  expect(second.location).toBeNull();
  expect(second).not.toHaveProperty('radius_km');
});

test('gives up on a hanging geocode call and still saves', async () => {
  jest.useFakeTimers();
  try {
    (supabase.functions.invoke as jest.Mock).mockReturnValueOnce(new Promise(() => {}));

    const saving = upsertSeekerPrefs(BASE_INPUT);
    await jest.advanceTimersByTimeAsync(GEOCODE_TIMEOUT_MS);
    await expect(saving).resolves.toBeUndefined();

    const payload = upsertMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload.city).toBe('Köln');
    expect(payload.location).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test('still throws the seeker_prefs upsert error itself (geocoding failure is the only tolerated failure)', async () => {
  setFunctionResult('geocode-city', { data: { lat: 50.9375, lon: 6.9603 }, error: null });
  upsertMock = jest.fn((_payload: unknown) =>
    Promise.resolve({ data: null, error: new Error('db down') }),
  );
  (supabase.from as unknown as jest.Mock).mockImplementation(() => ({ upsert: upsertMock }));

  await expect(upsertSeekerPrefs(BASE_INPUT)).rejects.toThrow('db down');
});
