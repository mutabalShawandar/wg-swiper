import type { DiscoverCard } from './types';

/**
 * Fictional demo data until the discovery feed hook exists. No real people, no photos
 * (placeholders render), no birthdates/emails/addresses.
 */
export const mockCards: DiscoverCard[] = [
  {
    kind: 'listing',
    id: 'mock-listing-1',
    title: 'Helles Zimmer in 3er-WG',
    city: 'Berlin',
    district: 'Neukölln',
    rentWarm: 620,
    rentCold: 480,
    roomSize: 16,
    wgType: 'professional',
    wgSize: 3,
    availableFrom: '2027-02-01',
    description: 'Ruhige Berufstätigen-WG mit Balkon und großer Küche.',
    photos: [],
    tags: ['nonSmoker', 'tidy', 'cookingTogether'],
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
    tags: ['nonSmoker', 'cookingTogether', 'earlyBird'],
  },
  {
    kind: 'listing',
    id: 'mock-listing-2',
    title: 'Altbau-Zimmer nahe Uni',
    city: 'Köln',
    district: 'Ehrenfeld',
    rentWarm: 540,
    roomSize: 14,
    wgType: 'student',
    wgSize: 4,
    availableFrom: '2027-01-15',
    photos: [],
    tags: ['social', 'pets'],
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
    tags: ['quiet', 'nightOwl'],
  },
];
