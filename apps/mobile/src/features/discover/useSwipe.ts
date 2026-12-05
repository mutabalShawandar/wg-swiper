import { useMutation, useQueryClient } from '@tanstack/react-query';
import { matchesQueryKey } from '@/features/matches';
import { swipeProfile } from './api';
import type { SwipeDirection } from './types';

/**
 * Records a like/pass via the real `swipe()` RPC (see `docs/api.md`). On a mutual like
 * (`matched: true`) it invalidates the matches feature's own query key -- imported from its
 * public surface (`@/features/matches`), not an internal file, per CLAUDE.md's "features share
 * via src/ui or src/lib" rule; a query key re-export is exactly what that surface is for -- so
 * the new match shows up on the Matches tab without the user needing to restart the app.
 */
export function useSwipe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { targetId: string; direction: SwipeDirection }) => swipeProfile(params),
    onSuccess: (result) => {
      if (result.matched) void queryClient.invalidateQueries({ queryKey: matchesQueryKey });
    },
  });
}
