import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { sendMessageSchema } from './schema';
import type { ChatMessage } from './types';

// See `types.ts` for the contract note. `sender_id` is not sent on insert: like the other owner
// columns documented in `docs/api.md` (e.g. `profile_tags.profile_id`), it defaults to
// `auth.uid()` server-side (see the `messages` table definition) and is read back with
// `.select()`.

const messageSchema = z.object({
  id: z.string().uuid(),
  match_id: z.string().uuid(),
  sender_id: z.string().uuid(),
  body: z.string(),
  created_at: z.string(),
});

const messagesSchema = z.array(messageSchema);

export async function fetchMessages(matchId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('id, match_id, sender_id, body, created_at')
    .eq('match_id', matchId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return messagesSchema.parse(data);
}

export async function sendMessage(params: { matchId: string; body: string }): Promise<ChatMessage> {
  const { body } = sendMessageSchema.parse({ body: params.body });
  const { data, error } = await supabase
    .from('messages')
    .insert({ match_id: params.matchId, body })
    .select('id, match_id, sender_id, body, created_at')
    .single();
  if (error) throw error;
  return messageSchema.parse(data);
}
