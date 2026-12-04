import * as SecureStore from 'expo-secure-store';
import { CHUNK_SIZE, MAX_CHUNKS, createChunkedSecureStorage, safeKey } from '@/lib/secureStorage';

function fakeStore() {
  const data = new Map<string, string>();
  const options: unknown[] = [];
  return {
    data,
    options,
    getItemAsync: jest.fn(async (k: string, o?: unknown) => {
      options.push(o);
      return data.get(k) ?? null;
    }),
    setItemAsync: jest.fn(async (k: string, v: string, o?: unknown) => {
      if (!/^[A-Za-z0-9._-]+$/.test(k)) throw new Error(`invalid key ${k}`);
      if (v.length > 2048) throw new Error('value too large');
      options.push(o);
      data.set(k, v);
    }),
    deleteItemAsync: jest.fn(async (k: string) => {
      data.delete(k);
    }),
  };
}

const KEY = 'sb-127.0.0.1-auth-token';

test('round-trips a small value', async () => {
  const store = fakeStore();
  const storage = createChunkedSecureStorage(store);
  await storage.setItem(KEY, '{"a":1}');
  expect(await storage.getItem(KEY)).toBe('{"a":1}');
});

test('splits values larger than SecureStore allows into chunks and joins them back', async () => {
  const store = fakeStore();
  const storage = createChunkedSecureStorage(store);
  const big = 'x'.repeat(CHUNK_SIZE * 2 + 17);
  await storage.setItem(KEY, big);
  expect(store.data.get(`${KEY}.n`)).toBe('3');
  expect(await storage.getItem(KEY)).toBe(big);
});

test('a shorter value removes stale chunks of the previous one', async () => {
  const store = fakeStore();
  const storage = createChunkedSecureStorage(store);
  await storage.setItem(KEY, 'y'.repeat(CHUNK_SIZE * 3));
  await storage.setItem(KEY, 'short');
  expect([...store.data.keys()].sort()).toEqual([`${KEY}.0`, `${KEY}.n`]);
  expect(await storage.getItem(KEY)).toBe('short');
});

test('removeItem deletes every chunk and the count', async () => {
  const store = fakeStore();
  const storage = createChunkedSecureStorage(store);
  await storage.setItem(KEY, 'z'.repeat(CHUNK_SIZE + 1));
  await storage.removeItem(KEY);
  expect(store.data.size).toBe(0);
  expect(await storage.getItem(KEY)).toBeNull();
});

test('missing or corrupt chunks read as no session', async () => {
  const store = fakeStore();
  const storage = createChunkedSecureStorage(store);
  expect(await storage.getItem(KEY)).toBeNull();
  await storage.setItem(KEY, 'w'.repeat(CHUNK_SIZE + 5));
  store.data.delete(`${KEY}.1`);
  expect(await storage.getItem(KEY)).toBeNull();
  store.data.set(`${KEY}.n`, 'garbage');
  expect(await storage.getItem(KEY)).toBeNull();
});

test('keys are sanitised for SecureStore and tokens stay on this device', async () => {
  expect(safeKey('sb-abc:auth/token')).toBe('sb-abc_auth_token');
  const store = fakeStore();
  const storage = createChunkedSecureStorage(store);
  await storage.setItem('sb-abc:auth/token', 'v');
  expect(await storage.getItem('sb-abc:auth/token')).toBe('v');
  for (const o of store.options) {
    expect(o).toEqual({ keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
});

describe('interrupted writes', () => {
  test('chunks written before the count was set are removed on sign-out', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    // Write stopped after the chunks but before `.n`.
    store.data.set(`${KEY}.0`, 'old-token-part-0');
    store.data.set(`${KEY}.1`, 'old-token-part-1');
    expect(await storage.getItem(KEY)).toBeNull();
    await storage.removeItem(KEY);
    expect(store.data.size).toBe(0);
  });

  test('chunks beyond a stale count are removed on sign-out', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    await storage.setItem(KEY, 'a'.repeat(CHUNK_SIZE + 1)); // 2 chunks, count 2
    // A later, longer write stopped before updating the count.
    store.data.set(`${KEY}.2`, 'orphan-2');
    store.data.set(`${KEY}.3`, 'orphan-3');
    await storage.removeItem(KEY);
    expect(store.data.size).toBe(0);
  });

  test('a shorter re-write removes extra old chunks, counted or not', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    await storage.setItem(KEY, 'b'.repeat(CHUNK_SIZE * 2 + 1)); // 3 chunks
    store.data.set(`${KEY}.3`, 'orphan-3');
    await storage.setItem(KEY, 'short');
    expect([...store.data.keys()].sort()).toEqual([`${KEY}.0`, `${KEY}.n`]);
    expect(await storage.getItem(KEY)).toBe('short');
  });

  test('chunks with gaps and no count are all removed on sign-out', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    // A failed write left chunks 0 and 2 but not 1, and no `.n`.
    store.data.set(`${KEY}.0`, 'old-token-part-0');
    store.data.set(`${KEY}.2`, 'old-token-part-2');
    expect(await storage.getItem(KEY)).toBeNull();
    await storage.removeItem(KEY);
    expect(store.data.size).toBe(0);
  });

  test('a shorter re-write over a gapped leftover leaves only the new chunks', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    store.data.set(`${KEY}.0`, 'old-0');
    store.data.set(`${KEY}.2`, 'old-2');
    store.data.set(`${KEY}.5`, 'old-5');
    await storage.setItem(KEY, 'short');
    expect([...store.data.keys()].sort()).toEqual([`${KEY}.0`, `${KEY}.n`]);
    expect(await storage.getItem(KEY)).toBe('short');
  });

  test('cleanup is bounded and deletes the count last', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    await storage.removeItem(KEY);
    const deleted = store.deleteItemAsync.mock.calls.map(([k]) => k);
    expect(deleted).toHaveLength(MAX_CHUNKS + 1);
    expect(deleted.at(-1)).toBe(`${KEY}.n`);
  });

  test('chunks are written in order so an interruption leaves no gaps', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    await storage.setItem(KEY, 'c'.repeat(CHUNK_SIZE * 2 + 1));
    const written = store.setItemAsync.mock.calls.map(([k]) => k);
    expect(written).toEqual([`${KEY}.0`, `${KEY}.1`, `${KEY}.2`, `${KEY}.n`]);
  });
});
