import { useMutation, useQueryClient } from '@tanstack/react-query';
import { sendMessage } from './api';
import { messagesQueryKey } from './useMessages';

export function useSendMessage(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => sendMessage({ matchId, body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: messagesQueryKey(matchId) });
    },
  });
}
