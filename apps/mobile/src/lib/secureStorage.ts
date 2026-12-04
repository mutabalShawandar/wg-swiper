import * as SecureStore from 'expo-secure-store';

/**
 * Supabase auth storage backed by the OS keychain / keystore (expo-secure-store).
 *
 * A Supabase session (access + refresh token + user JSON) is often larger than the ~2 KB that
 * SecureStore guarantees per value, so values are split into chunks. Layout per key:
 *   `<key>.n`   number of chunks
 *   `<key>.<i>` chunk i
 * Keys are sanitised because SecureStore only accepts [A-Za-z0-9._-].
 */
export const CHUNK_SIZE = 1800;
/** Upper bound for cleanup probing (~115 KB); a session is a few KB. */
export const MAX_CHUNKS = 64;

type Store = Pick<typeof SecureStore, 'getItemAsync' | 'setItemAsync' | 'deleteItemAsync'>;

const OPTIONS: SecureStore.SecureStoreOptions = {
  // Tokens are readable only while the device is unlocked and never leave it via backups.
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export function safeKey(key: string) {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

export function createChunkedSecureStorage(store: Store = SecureStore) {
  async function removeChunks(base: string) {
    const raw = Number(await store.getItemAsync(`${base}.n`, OPTIONS));
    const count = Number.isInteger(raw) && raw > 0 ? Math.min(raw, MAX_CHUNKS) : 0;
    await Promise.all(
      Array.from({ length: count }, (_, i) => store.deleteItemAsync(`${base}.${i}`, OPTIONS)),
    );
    // An interrupted write can leave chunks beyond the stored count (or with no count at all).
    // Probe upward so sign-out never leaves old token pieces in the keychain.
    for (let i = count; i < MAX_CHUNKS; i++) {
      if ((await store.getItemAsync(`${base}.${i}`, OPTIONS)) === null) break;
      await store.deleteItemAsync(`${base}.${i}`, OPTIONS);
    }
    await store.deleteItemAsync(`${base}.n`, OPTIONS);
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const base = safeKey(key);
      const raw = await store.getItemAsync(`${base}.n`, OPTIONS);
      if (raw === null) return null;
      const count = Number(raw);
      if (!Number.isInteger(count) || count < 0) return null;
      const parts = await Promise.all(
        Array.from({ length: count }, (_, i) => store.getItemAsync(`${base}.${i}`, OPTIONS)),
      );
      // A missing chunk means a write was interrupted; treat it as no session rather than
      // handing Supabase corrupt JSON.
      if (parts.some((p) => p === null)) return null;
      return parts.join('');
    },
    async setItem(key: string, value: string): Promise<void> {
      const base = safeKey(key);
      await removeChunks(base);
      const chunks: string[] = [];
      for (let i = 0; i < value.length; i += CHUNK_SIZE)
        chunks.push(value.slice(i, i + CHUNK_SIZE));
      await Promise.all(chunks.map((c, i) => store.setItemAsync(`${base}.${i}`, c, OPTIONS)));
      // Count last: a reader never sees a count whose chunks are not written yet.
      await store.setItemAsync(`${base}.n`, String(chunks.length), OPTIONS);
    },
    async removeItem(key: string): Promise<void> {
      await removeChunks(safeKey(key));
    },
  };
}
