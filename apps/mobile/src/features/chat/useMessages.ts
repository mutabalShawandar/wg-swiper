import { useQuery } from '@tanstack/react-query';
import { fetchMessages } from './api';

export const messagesQueryKey = (matchId: string) => ['chat', 'messages', matchId] as const;

/** Poll a few times a minute while the thread is open; no realtime subscription this round. */
export const MESSAGE_POLL_INTERVAL_MS = 4000;

/**
 * `active` should be true only while the thread screen is mounted (the caller passes it from a
 * mount-tracking effect), so polling stops as soon as the screen is left. This repo's installed
 * `expo-router` does not expose `@react-navigation/native`'s `useIsFocused`, so mount/unmount is
 * the simplification used instead of true tab-focus tracking; see the `.agents/` entry for this
 * branch.
 */
export function useMessages(matchId: string | undefined, active: boolean) {
  return useQuery({
    queryKey: messagesQueryKey(matchId ?? ''),
    queryFn: () => fetchMessages(matchId!),
    enabled: !!matchId,
    refetchInterval: active ? MESSAGE_POLL_INTERVAL_MS : false,
    refetchIntervalInBackground: false,
  });
}
