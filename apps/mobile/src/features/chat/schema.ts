import { z } from 'zod';

/** Matches `messages_body_length`, the `body` CHECK constraint on `public.messages` (see `types.ts`). */
export const MESSAGE_MAX_LENGTH = 2000;

// Messages are i18n keys; the screen translates them.
export const sendMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'chat.validation.bodyRequired')
    .max(MESSAGE_MAX_LENGTH, 'chat.validation.bodyTooLong'),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;

/** First error message (an i18n key) for the body field, for inline display. */
export function bodyError(error: z.ZodError): string | undefined {
  return error.issues.find((issue) => issue.path[0] === 'body')?.message;
}
