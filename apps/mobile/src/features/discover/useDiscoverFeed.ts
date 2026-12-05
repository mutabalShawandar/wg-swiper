import { useMemo } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { coverPhotoRef, fetchDiscoveryPage, mapRowToCard, signPhotoUrls } from './api';
import type { DiscoverCard } from './types';

export const discoverFeedQueryKey = ['discover', 'feed'] as const;

export type DiscoverFeed = {
  cards: DiscoverCard[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  /** Call when the deck is running low; no-ops if there is no next page or one is in flight. */
  fetchMore: () => void;
  /** True while a next page is being fetched (cards run out, more may still be coming). */
  isFetchingMore: boolean;
};

/**
 * TanStack Query hook around `get_discovery_feed` (see `docs/api.md`). Cursor-based pagination:
 * `useInfiniteQuery` keeps one page per `fetchMore()` call, keyed by each page's own last-row
 * cursor (`getNextPageParam`), and `hasNextPage` turns false once a page comes back short (see
 * `fetchDiscoveryPage`). Photo signing is a second, smaller query per bucket (same two-step
 * pattern as `@/features/matches`' `useMatchPhotoUrls`): only the cover photo of each card is
 * ever shown, so only those paths get signed, not every photo on every listing.
 */
export function useDiscoverFeed(): DiscoverFeed {
  const feed = useInfiniteQuery({
    queryKey: discoverFeedQueryKey,
    queryFn: ({ pageParam }) => fetchDiscoveryPage(pageParam),
    initialPageParam: null as string | null,
    // `hasNextPage` is `nextCursor !== undefined`, not just truthy, so `null` (no more pages)
    // must become `undefined` here rather than being passed through.
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const rows = useMemo(() => feed.data?.pages.flatMap((p) => p.rows) ?? [], [feed.data]);

  const profilePaths: string[] = [];
  const listingPaths: string[] = [];
  for (const row of rows) {
    const ref = coverPhotoRef(row);
    if (!ref) continue;
    (ref.bucket === 'profile-photos' ? profilePaths : listingPaths).push(ref.path);
  }

  const profileUrls = useQuery({
    queryKey: ['discover', 'photoUrls', 'profile-photos', profilePaths],
    queryFn: () => signPhotoUrls('profile-photos', profilePaths),
    enabled: profilePaths.length > 0,
    staleTime: 30 * 60_000,
  });
  const listingUrls = useQuery({
    queryKey: ['discover', 'photoUrls', 'listing-photos', listingPaths],
    queryFn: () => signPhotoUrls('listing-photos', listingPaths),
    enabled: listingPaths.length > 0,
    staleTime: 30 * 60_000,
  });

  const cards = useMemo(
    () =>
      rows.map((row) => {
        const ref = coverPhotoRef(row);
        const urls = ref?.bucket === 'profile-photos' ? profileUrls.data : listingUrls.data;
        return mapRowToCard(row, ref ? urls?.[ref.path] : undefined);
      }),
    [rows, profileUrls.data, listingUrls.data],
  );

  return {
    cards,
    isLoading: feed.isLoading,
    isError: feed.isError,
    refetch: () => void feed.refetch(),
    fetchMore: () => {
      if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
    },
    isFetchingMore: feed.isFetchingNextPage,
  };
}
