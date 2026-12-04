import { mockCards } from './mockCards';
import type { DiscoverCard } from './types';

export type DiscoverFeed = {
  cards: DiscoverCard[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
};

/**
 * Placeholder for the TanStack Query hook around `get_discovery_feed`. Returns the same shape
 * the screen will consume so swapping in real data only touches this file.
 */
export function useDiscoverFeed(): DiscoverFeed {
  return { cards: mockCards, isLoading: false, isError: false, refetch: () => {} };
}
