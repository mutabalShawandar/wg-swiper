/**
 * PLACEHOLDER CONTRACT (issue #35, mobile side of the chat MVP): at the time this was built,
 * the parallel DB task (issue #34, branch `feat/chat-db`) had not landed a `messages` table or
 * documented it in `docs/api.md`. This shape follows the placeholder from the issue: a
 * `messages` table (`id, match_id, sender_id, body, created_at`) written via a direct
 * authenticated insert (not an RPC), RLS scoped to match participants, body max 2000 chars.
 * Once the real contract lands, update this file, `api.ts` and `schema.ts` to match it exactly.
 */
export type ChatMessage = {
  id: string;
  match_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};
