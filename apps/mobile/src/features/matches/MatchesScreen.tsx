import { useCallback } from 'react';
import { FlatList, StyleSheet, type ListRenderItemInfo } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/ui';
import { MatchRow } from './MatchRow';
import { MatchesEmpty, MatchesError, MatchesLoading } from './MatchesStates';
import type { Match } from './types';
import { useMatches, useMatchPhotoUrls } from './useMatches';

export function MatchesScreen() {
  const { colors, spacing } = useTheme();
  const { data: matches, isLoading, isError, refetch } = useMatches();

  const firstPhotoPaths = (matches ?? [])
    .map((m) => m.photo_paths[0])
    .filter((p): p is string => !!p);
  const { data: urlByPath } = useMatchPhotoUrls(firstPhotoPaths);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Match>) => {
      const path = item.photo_paths[0];
      return <MatchRow match={item} photoUrl={path ? urlByPath?.[path] : undefined} />;
    },
    [urlByPath],
  );

  let content;
  if (isLoading) content = <MatchesLoading />;
  else if (isError) content = <MatchesError onRetry={refetch} />;
  else if (!matches || matches.length === 0) content = <MatchesEmpty />;
  else
    content = (
      <FlatList
        data={matches}
        keyExtractor={(m) => m.match_id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
      />
    );

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      {content}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
