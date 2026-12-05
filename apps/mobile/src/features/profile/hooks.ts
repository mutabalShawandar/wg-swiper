import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/features/auth';
import {
  deleteProfilePhoto,
  fetchFullProfile,
  fetchLifestyleTags,
  fetchProfilePhotos,
  fetchProfileTagSlugs,
  fetchSeekerPrefs,
  reorderProfilePhotos,
  setProfileTags,
  signPhotoUrls,
  updateProfileBasics,
  uploadProfilePhoto,
  upsertSeekerPrefs,
} from './api';
import type { ProfilePhoto } from './schemas';

export const fullProfileQueryKey = (userId: string | undefined) =>
  ['profile', 'full', userId] as const;
export const seekerPrefsQueryKey = (userId: string | undefined) =>
  ['profile', 'seekerPrefs', userId] as const;
export const lifestyleTagsQueryKey = ['profile', 'lifestyleTags'] as const;
export const profileTagsQueryKey = (userId: string | undefined) =>
  ['profile', 'tags', userId] as const;
export const profilePhotosQueryKey = (userId: string | undefined) =>
  ['profile', 'photos', userId] as const;

export function useFullProfile() {
  const { user } = useSession();
  const userId = user?.id;
  return useQuery({
    queryKey: fullProfileQueryKey(userId),
    queryFn: () => fetchFullProfile(userId!),
    enabled: !!userId,
  });
}

export function useUpdateProfileBasics() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof updateProfileBasics>[1]) =>
      updateProfileBasics(user!.id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: fullProfileQueryKey(user?.id) });
    },
  });
}

export function useSeekerPrefs() {
  const { user } = useSession();
  const userId = user?.id;
  return useQuery({
    queryKey: seekerPrefsQueryKey(userId),
    queryFn: () => fetchSeekerPrefs(userId!),
    enabled: !!userId,
  });
}

export function useUpsertSeekerPrefs() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: upsertSeekerPrefs,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: seekerPrefsQueryKey(user?.id) });
    },
  });
}

/** Reference data (lifestyle tag catalog); rarely changes. */
export function useLifestyleTags() {
  return useQuery({
    queryKey: lifestyleTagsQueryKey,
    queryFn: fetchLifestyleTags,
    staleTime: 60 * 60_000,
  });
}

export function useProfileTags() {
  const { user } = useSession();
  const userId = user?.id;
  return useQuery({
    queryKey: profileTagsQueryKey(userId),
    queryFn: () => fetchProfileTagSlugs(userId!),
    enabled: !!userId,
  });
}

export function useSetProfileTags() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (slugs: string[]) => setProfileTags(user!.id, slugs),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profileTagsQueryKey(user?.id) });
    },
  });
}

export function useProfilePhotos() {
  const { user } = useSession();
  const userId = user?.id;
  const rows = useQuery({
    queryKey: profilePhotosQueryKey(userId),
    queryFn: () => fetchProfilePhotos(userId!),
    enabled: !!userId,
  });
  const paths = rows.data?.map((p) => p.path) ?? [];
  const urls = useQuery({
    queryKey: [...profilePhotosQueryKey(userId), 'signedUrls', paths],
    queryFn: () => signPhotoUrls(paths),
    enabled: paths.length > 0,
    // Re-sign well before the 1 h TTL expires.
    staleTime: 30 * 60_000,
  });
  return {
    photos: rows.data ?? [],
    urlByPath: urls.data ?? {},
    isLoading: rows.isLoading,
    isError: rows.isError,
    error: rows.error,
    refetch: rows.refetch,
  };
}

export function useUploadProfilePhoto() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      existing,
      fileUri,
      mimeType,
    }: {
      existing: ProfilePhoto[];
      fileUri: string;
      mimeType: string;
    }) => uploadProfilePhoto(user!.id, existing, fileUri, mimeType),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profilePhotosQueryKey(user?.id) });
    },
  });
}

export function useDeleteProfilePhoto() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteProfilePhoto,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profilePhotosQueryKey(user?.id) });
    },
  });
}

export function useReorderProfilePhotos() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: reorderProfilePhotos,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profilePhotosQueryKey(user?.id) });
    },
  });
}
