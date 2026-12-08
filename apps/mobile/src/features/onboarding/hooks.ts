import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSession, ownProfileQueryKey } from '@/features/auth';
import {
  completeOnboarding,
  fullProfileQueryKey,
  saveBasics,
  setProfileTags,
  upsertSeekerPrefs,
  type BasicsInput,
  type Role,
  type WgType,
} from '@/features/profile';

/** Saved as soon as step 1 is confirmed, so it survives the user closing the app mid-wizard. */
export function useSaveBasics() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BasicsInput) => saveBasics(user!.id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: fullProfileQueryKey(user?.id) });
    },
  });
}

type FinishInput = {
  role: Role;
  seekerPrefs: {
    city: string;
    budgetMax: number;
    preferredWgTypes: WgType[];
    moveInFrom: string | null;
  } | null;
  tagSlugs: string[];
};

/**
 * Final step: locks in the role (`complete_onboarding`), then — only now allowed by RLS — saves
 * seeker prefs and lifestyle tags. Order matters: `seeker_prefs` writes require an already
 * onboarded seeker.
 */
export function useFinishOnboarding() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ role, seekerPrefs, tagSlugs }: FinishInput) => {
      await completeOnboarding(role);
      if (seekerPrefs) {
        // Geocodes `seekerPrefs.city` and folds a real `location`/`radius_km` into the payload
        // when that resolves (issue #65); shared with the profile-edit search-prefs card below
        // since both save paths call the same `upsertSeekerPrefs`.
        await upsertSeekerPrefs({
          city: seekerPrefs.city,
          budgetMax: seekerPrefs.budgetMax,
          preferredWgTypes: seekerPrefs.preferredWgTypes,
          moveInFrom: seekerPrefs.moveInFrom ?? '',
        });
      }
      if (tagSlugs.length > 0) {
        await setProfileTags(user!.id, tagSlugs);
      }
    },
    onSuccess: () => {
      // The guard reads this narrow query to decide when to leave the onboarding stack.
      void queryClient.invalidateQueries({ queryKey: ownProfileQueryKey(user?.id) });
      void queryClient.invalidateQueries({ queryKey: fullProfileQueryKey(user?.id) });
    },
  });
}
