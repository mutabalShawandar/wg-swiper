import type { DiscoverCard } from './types';

/**
 * Fictional demo data, used only by `swipeDeck.test.tsx`/`mockCards.test.ts` and no longer by the
 * real screen (`useDiscoverFeed` now calls `get_discovery_feed`, see `api.ts`). Kept for those
 * tests rather than deleted outright (CLAUDE.md: "mock path should not ship ... as the active
 * path", not that it must be removed entirely). No real people, no photos (placeholders render),
 * no birthdates/emails/addresses. `wgType`/`tags` use the real catalog values (`wg_type` enum,
 * `lifestyle_tags.slug`), not invented ones, so this data can't drift from the real contract the
 * way the original mock did.
 */
export const mockCards: DiscoverCard[] = [
  {
    kind: 'listing',
    id: 'mock-listing-1',
    city: 'Berlin',
    district: 'Neukölln',
    rentWarm: 620,
    rentCold: 480,
    roomSize: 16,
    wgType: 'berufstaetigen_wg',
    wgSize: 3,
    availableFrom: '2027-02-01',
    description: 'Ruhige Berufstätigen-WG mit Balkon und großer Küche.',
    photos: [],
    tags: ['non_smoker', 'very_tidy', 'cooking_together'],
  },
  {
    kind: 'seeker',
    id: 'mock-seeker-1',
    displayName: 'Lena',
    age: 24,
    city: 'Leipzig',
    district: 'Plagwitz',
    bio: 'Masterstudentin, spiele Cello, koche gern für alle.',
    budgetMax: 450,
    moveInFrom: '2027-03-01',
    photos: [],
    tags: ['non_smoker', 'cooking_together', 'early_bird'],
  },
  {
    kind: 'listing',
    id: 'mock-listing-2',
    city: 'Köln',
    district: 'Ehrenfeld',
    rentWarm: 540,
    roomSize: 14,
    wgType: 'studenten_wg',
    wgSize: 4,
    availableFrom: '2027-01-15',
    photos: [],
    tags: ['wg_events', 'pet_friendly'],
  },
  {
    kind: 'seeker',
    id: 'mock-seeker-2',
    displayName: 'Jonas',
    age: 29,
    city: 'Hamburg',
    budgetMax: 700,
    moveInFrom: '2027-04-01',
    photos: [],
    tags: ['quiet', 'night_owl'],
  },
];
