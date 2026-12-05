import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text, useTheme } from '@/ui';
import { formatMessageTime } from './format';
import type { ChatMessage } from './types';

export function MessageBubble({
  message,
  isMine,
  otherName,
}: {
  message: ChatMessage;
  isMine: boolean;
  otherName: string;
}) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const time = formatMessageTime(message.created_at, i18n.language);
  const label = t(isMine ? 'chat.message.fromYou' : 'chat.message.fromOther', {
    name: otherName,
    body: message.body,
    time,
  });

  return (
    <View
      style={[styles.row, { justifyContent: isMine ? 'flex-end' : 'flex-start' }]}
      accessible
      accessibilityLabel={label}
    >
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: isMine ? colors.primary : colors.surface,
            borderRadius: radii.md,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
          },
        ]}
      >
        <Text color={isMine ? 'onPrimary' : 'text'}>{message.body}</Text>
        <Text
          variant="caption"
          color={isMine ? 'onPrimary' : 'textMuted'}
          style={styles.time}
          importantForAccessibility="no"
        >
          {time}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', width: '100%' },
  bubble: { maxWidth: '80%', gap: 2 },
  time: { alignSelf: 'flex-end' },
});
