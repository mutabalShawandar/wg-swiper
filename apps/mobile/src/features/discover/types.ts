/**
 * View model for one card in the Discover stack. Deliberately decoupled from DB rows so the
 * later data hook can map `get_discovery_feed` results into it. It only carries data that is
 * safe to show another user: age (never birthdate), city/district (never address, PLZ or
 * coordinates), no email.
 */

/** Lifestyle tag keys; labels come from i18n `discover.tags.<key>`. */
export type LifestyleTag =
  | 'nonSmoker'
  | 'smoker'
  | 'pets'
  | 'tidy'
  | 'nightOwl'
  | 'earlyBird'
  | 'cookingTogether'
  | 'quiet'
  | 'social';

export type WgType = 'student' | 'professional' | 'mixed' | 'purpose';

type CardBase = {
  id: string;
  city: string;
  district?: string;
  /** Remote photo URIs, first is the cover. Empty → placeholder. */
  photos: string[];
  tags: LifestyleTag[];
};

export type SeekerCard = CardBase & {
  kind: 'seeker';
  displayName: string;
  age: number;
  bio?: string;
  /** Monthly warm rent budget in whole euros. */
  budgetMax: number;
  /** ISO date `YYYY-MM-DD`; shown as month/year only. */
  moveInFrom: string;
};

export type ListingCard = CardBase & {
  kind: 'listing';
  title: string;
  /** Whole euros per month. */
  rentWarm: number;
  rentCold?: number;
  /** Square metres. */
  roomSize: number;
  wgType: WgType;
  /** Number of people in the flat including the new tenant. */
  wgSize: number;
  /** ISO date `YYYY-MM-DD`; shown as month/year only. */
  availableFrom: string;
  description?: string;
};

export type DiscoverCard = SeekerCard | ListingCard;

export type SwipeDirection = 'like' | 'pass';
