import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchConsentStatus,
  fetchOwnProfile,
  recordConsent,
  requestPasswordReset,
  signInWithEmail,
  signOut,
  signUpWithEmail,
  updatePassword,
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
/** New-password screen (issue #23), after a password-reset link. */
export const useUpdatePassword = () => useMutation({ mutationFn: updatePassword });

/** Query key of the signed-in user's consent status. Invalidated after `record_consent`. */
export const consentStatusQueryKey = (userId: string | undefined) =>
  ['auth', 'consentStatus', userId] as const;

export function useConsentStatus() {
  const { user } = useSession();
  const userId = user?.id;
  return useQuery({
    queryKey: consentStatusQueryKey(userId),
    queryFn: fetchConsentStatus,
    enabled: !!userId,
  });
}

/** The guard re-reads `consentStatus` after this resolves, so it moves on by itself. */
export function useRecordConsent() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recordConsent,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: consentStatusQueryKey(user?.id) });
    },
  });
}
