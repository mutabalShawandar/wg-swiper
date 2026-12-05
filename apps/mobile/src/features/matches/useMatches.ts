import { useQuery } from '@tanstack/react-query';
import { fetchMatches, signMatchPhotoUrls } from './api';

export const matchesQueryKey = ['matches', 'list'] as const;

export function useMatches() {
  return useQuery({ queryKey: matchesQueryKey, queryFn: fetchMatches });
}

/** Signed URLs for the given photo paths (e.g. one per match's first photo). */
export function useMatchPhotoUrls(paths: string[]) {
  return useQuery({
    queryKey: ['matches', 'signedUrls', paths],
    queryFn: () => signMatchPhotoUrls(paths),
    enabled: paths.length > 0,
    // Re-sign well before the 1 h TTL expires.
    staleTime: 30 * 60_000,
  });
}
