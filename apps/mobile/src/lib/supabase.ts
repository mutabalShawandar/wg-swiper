import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { createChunkedSecureStorage } from './secureStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Fail loudly at startup rather than with obscure network errors later. Jest mocks this module
// (see __tests__/setup/jest.setup.js), so tests never need real values.
if (!url || !anonKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY. Copy apps/mobile/.env.example to .env.',
  );
}

export const supabaseUrl = url;
/** The anon key is public by design (RLS protects data); the service-role key never ships. */
export const supabaseAnonKey = anonKey;

export const supabase = createClient(url, anonKey, {
  auth: {
    // Tokens live in the keychain/keystore. The web build (dev only) has no SecureStore, so it
    // falls back to AsyncStorage, i.e. localStorage.
    storage: Platform.OS === 'web' ? AsyncStorage : createChunkedSecureStorage(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // PKCE: OAuth and email links return a one-time code that only this device can exchange.
    flowType: 'pkce',
  },
});
