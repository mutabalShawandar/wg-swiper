/**
 * Maps a `sendMessage` failure to an i18n key. `messages_insert_participant` (see
 * `supabase/migrations/20261205024127_chat_messages.sql`) rejects an insert with Postgres
 * `42501` (insufficient_privilege) when the sender isn't a match participant, spoofs
 * `sender_id`, or the match has ended (`unmatched_at` set by `unmatch()` or `block()`/
 * `report_user()` — both end a match the same way). The thread screen only reaches a match the
 * caller is actually part of (via `get_matches()`, which already filters to active matches, and
 * never sends `sender_id` itself), so in practice the only way a real user hits this code is the
 * match ending while the thread is open; that's the one case worth a specific message instead
 * of the generic `chat.sendError`.
 */
export function sendMessageErrorKey(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === '42501') return 'chat.errors.matchEnded';
  return 'chat.sendError';
}
