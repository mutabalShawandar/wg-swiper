import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Avatar, Text, useTheme } from '@/ui';
import type { Match } from './types';

export function MatchRow({ match, photoUrl }: { match: Match; photoUrl?: string }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const router = useRouter();

  const openThread = () => {
    router.push({
      pathname: '/(tabs)/matches/[matchId]',
      params: { matchId: match.match_id, otherName: match.display_name },
    });
  };

  return (
    <Pressable
      onPress={openThread}
      accessibilityRole="button"
      accessibilityLabel={t('matches.item.accessibilityLabel', { name: match.display_name })}
      style={({ pressed }) => [
        styles.row,
        { gap: spacing.md, paddingVertical: spacing.sm, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Avatar
        uri={photoUrl}
        accessibilityLabel={t('matches.item.photo', { name: match.display_name })}
        size={56}
      />
      <View style={styles.text}>
        <Text variant="label">{t('matches.item.title', { name: match.display_name, age: match.age })}</Text>
        <Text color="textMuted" variant="caption">
          {t('matches.item.subtitle')}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1 },
});
