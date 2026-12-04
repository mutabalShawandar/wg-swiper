import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/ui';
import { DiscoverError, DiscoverLoading } from './DiscoverStates';
import { SwipeDeck } from './SwipeDeck';
import type { DiscoverCard } from './types';
import { useDiscoverFeed } from './useDiscoverFeed';

export function DiscoverScreen() {
  const { colors } = useTheme();
  const { cards, isLoading, isError, refetch } = useDiscoverFeed();
  // Bumping the key remounts the deck, which resets it to the first card (demo only).
  const [round, setRound] = useState(0);

  // No-ops until the swipe RPC exists; the deck already advances on its own.
  const handleLike = useCallback((_card: DiscoverCard) => {}, []);
  const handlePass = useCallback((_card: DiscoverCard) => {}, []);

  let content;
  if (isLoading) content = <DiscoverLoading />;
  else if (isError) content = <DiscoverError onRetry={refetch} />;
  else
    content = (
      <SwipeDeck
        key={round}
        cards={cards}
        onLike={handleLike}
        onPass={handlePass}
        onRestart={() => setRound((r) => r + 1)}
      />
    );

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      {content}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
