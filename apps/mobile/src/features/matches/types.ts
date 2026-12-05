/** One row of `get_matches()` (see `docs/api.md`, "P2" section): the other person's card. */
export type Match = {
  match_id: string;
  matched_at: string;
  profile_id: string;
  role: 'seeker' | 'host';
  display_name: string;
  age: number;
  bio: string | null;
  tag_slugs: string[];
  photo_paths: string[];
};
