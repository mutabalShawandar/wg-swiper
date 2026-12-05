/**
 * Mirrors `public.messages` (see `supabase/migrations/20261205024127_chat_messages.sql`, merged
 * via #34/#36, and `docs/api.md` "Chat (messages)"): written via a direct authenticated insert
 * (not an RPC), RLS scoped to match participants, body 1-2000 chars.
 */
export type ChatMessage = {
  id: string;
  match_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};
