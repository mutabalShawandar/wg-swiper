import { useMutation, useQuery } from '@tanstack/react-query';
import {
  fetchOwnProfile,
  requestPasswordReset,
  signInWithEmail,
  signOut,
  signUpWithEmail,
} from './api';
import { useSession } from './sessionStore';
import { signInWithProvider } from './social';

/** Query key of the signed-in user's profile. Invalidate it after `complete_onboarding`. */
export const ownProfileQueryKey = (userId: string | undefined) =>
  ['auth', 'ownProfile', userId] as const;

export function useOwnProfile() {
  const { user } = useSession();
  const userId = user?.id;
  return useQuery({
    queryKey: ownProfileQueryKey(userId),
    queryFn: () => fetchOwnProfile(userId!),
    enabled: !!userId,
  });
}

export const useSignIn = () => useMutation({ mutationFn: signInWithEmail });
export const useSignUp = () => useMutation({ mutationFn: signUpWithEmail });
export const usePasswordReset = () => useMutation({ mutationFn: requestPasswordReset });
export const useSignOut = () => useMutation({ mutationFn: signOut });
export const useSocialSignIn = () => useMutation({ mutationFn: signInWithProvider });
