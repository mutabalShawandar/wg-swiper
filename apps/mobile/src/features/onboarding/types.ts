import type { Role, WgType } from '@/features/profile';

/** Everything the wizard collects before the final submit. */
export type OnboardingData = {
  role: Role | null;
  displayName: string;
  birthdate: string;
  city: string;
  budgetMax: string;
  wgTypes: WgType[];
  moveInFrom: string;
  tagSlugs: string[];
};

export const initialOnboardingData: OnboardingData = {
  role: null,
  displayName: '',
  birthdate: '',
  city: '',
  budgetMax: '',
  wgTypes: [],
  moveInFrom: '',
  tagSlugs: [],
};

/** Seekers get an extra "search preferences" step; hosts set listings later (out of scope here). */
export function stepsFor(role: Role | null): readonly string[] {
  return role === 'host'
    ? (['basics', 'tags', 'photos'] as const)
    : (['basics', 'prefs', 'tags', 'photos'] as const);
}
