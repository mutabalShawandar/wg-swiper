import { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/features/auth';
import { TextField, useTheme } from '@/ui';
import { sendMessageErrorKey } from './errors';
import { MessageBubble } from './MessageBubble';
import { bodyError, sendMessageSchema } from './schema';
import { ThreadEmpty, ThreadError, ThreadLoading } from './ThreadStates';
import type { ChatMessage } from './types';
import { useMessages } from './useMessages';
import { useSendMessage } from './useSendMessage';
import { SendButton } from './SendButton';

export function ThreadScreen({ matchId, otherName }: { matchId: string; otherName: string }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { user } = useSession();
  const listRef = useRef<FlatList<ChatMessage>>(null);

  // Polling stops as soon as this screen unmounts (no observer left to refetch); see
  // `useMessages` for why there is no stronger tab-focus check in this repo's `expo-router`.
  const { data: messages, isLoading, isError, refetch } = useMessages(matchId, true);
  const sendMessage = useSendMessage(matchId);

  const [body, setBody] = useState('');
  const [validationError, setValidationError] = useState<string | undefined>(undefined);

  const handleSend = useCallback(() => {
    const result = sendMessageSchema.safeParse({ body });
    if (!result.success) {
      setValidationError(bodyError(result.error));
      return;
    }
    setValidationError(undefined);
    sendMessage.mutate(result.data.body, {
      onSuccess: () => {
        setBody('');
        requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
      },
    });
  }, [body, sendMessage]);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<ChatMessage>) => (
      <MessageBubble message={item} isMine={item.sender_id === user?.id} otherName={otherName} />
    ),
    [otherName, user?.id],
  );

  let content;
  if (isLoading) content = <ThreadLoading />;
  else if (isError) content = <ThreadError onRetry={refetch} />;
  else if (!messages || messages.length === 0) content = <ThreadEmpty />;
  else
    content = (
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={renderItem}
        contentContainerStyle={[styles.list, { padding: spacing.md, gap: spacing.sm }]}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
      />
    );

  return (
    <SafeAreaView edges={['bottom']} style={[styles.root, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
      >
        <View style={styles.content}>{content}</View>
        <View
          style={[
            styles.inputRow,
            { padding: spacing.sm, borderTopColor: colors.border, gap: spacing.sm },
          ]}
        >
          <View style={styles.inputField}>
            <TextField
              label={t('chat.input.label')}
              placeholder={t('chat.input.placeholder')}
              value={body}
              onChangeText={(text) => {
                setBody(text);
                if (validationError) setValidationError(undefined);
              }}
              error={
                validationError
                  ? t(validationError)
                  : sendMessage.isError
                    ? t(sendMessageErrorKey(sendMessage.error))
                    : undefined
              }
              multiline
              maxLength={2000}
            />
          </View>
          <SendButton onPress={handleSend} loading={sendMessage.isPending} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1 },
  list: { flexGrow: 1, justifyContent: 'flex-end' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', borderTopWidth: StyleSheet.hairlineWidth },
  inputField: { flex: 1 },
});
