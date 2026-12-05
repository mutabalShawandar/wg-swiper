import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import type { Match } from './types';

const matchSchema = z.object({
  match_id: z.string().uuid(),
  matched_at: z.string(),
  profile_id: z.string().uuid(),
  role: z.enum(['seeker', 'host']),
  display_name: z.string(),
  age: z.number(),
  bio: z.string().nullable(),
  tag_slugs: z.array(z.string()),
  photo_paths: z.array(z.string()),
});

const matchesSchema = z.array(matchSchema);

export async function fetchMatches(): Promise<Match[]> {
  const { data, error } = await supabase.rpc('get_matches');
  if (error) throw error;
  return matchesSchema.parse(data);
}

// Private bucket (PR #27, `docs/api.md` "Storage (photos)"). Duplicated here rather than
// imported from the `profile` feature: features don't share internals (CLAUDE.md), only
// `src/ui`/`src/lib`, and this is a two-line call.
const PROFILE_PHOTO_BUCKET = 'profile-photos';
const PHOTO_SIGNED_URL_TTL = 3600;

export async function signMatchPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage
    .from(PROFILE_PHOTO_BUCKET)
    .createSignedUrls(paths, PHOTO_SIGNED_URL_TTL);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const row of data ?? []) {
    if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  }
  return out;
}
