// Public surface of the chat feature. Other features/routes import only from here.
export { ThreadScreen } from './ThreadScreen';
export { useMessages, messagesQueryKey, MESSAGE_POLL_INTERVAL_MS } from './useMessages';
export { useSendMessage } from './useSendMessage';
export { MESSAGE_MAX_LENGTH, sendMessageSchema } from './schema';
export type { ChatMessage } from './types';
