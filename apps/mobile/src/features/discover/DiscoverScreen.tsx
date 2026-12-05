import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Banner, useTheme } from '@/ui';
import { swipeErrorKey } from './errors';
import { DiscoverError, DiscoverLoading } from './DiscoverStates';
import { SwipeDeck } from './SwipeDeck';
import type { DiscoverCard, SwipeDirection } from './types';
import { useDiscoverFeed } from './useDiscoverFeed';
import { useSwipe } from './useSwipe';

/** How long the match/error notice stays up before it auto-dismisses. */
const MATCH_BANNER_MS = 5000;
const ERROR_BANNER_MS = 4000;

type ScreenBanner = { kind: 'match' } | { kind: 'error'; messageKey: string };

export function DiscoverScreen() {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const { cards, isLoading, isError, refetch, fetchMore, isFetchingMore } = useDiscoverFeed();
  const swipeMutation = useSwipe();
  // Bumping the key remounts the deck, which resets it to the first card -- used after a manual
  // refresh of an exhausted feed, since the old (fully swiped) page's cards are gone either way.
  const [round, setRound] = useState(0);
  const [banner, setBanner] = useState<ScreenBanner | null>(null);

  useEffect(() => {
    if (!banner) return;
    const ms = banner.kind === 'match' ? MATCH_BANNER_MS : ERROR_BANNER_MS;
    const id = setTimeout(() => setBanner(null), ms);
    return () => clearTimeout(id);
  }, [banner]);

  const handleSwipe = useCallback(
    (card: DiscoverCard, direction: SwipeDirection) => {
      swipeMutation.mutate(
        { targetId: card.id, direction },
        {
          onSuccess: (result) => {
            if (result.matched) setBanner({ kind: 'match' });
          },
          onError: (error) => {
            setBanner({ kind: 'error', messageKey: swipeErrorKey(error) });
          },
        },
      );
    },
    [swipeMutation],
  );

  const handleLike = useCallback((card: DiscoverCard) => handleSwipe(card, 'like'), [handleSwipe]);
  const handlePass = useCallback((card: DiscoverCard) => handleSwipe(card, 'pass'), [handleSwipe]);

  const handleRefresh = useCallback(() => {
    setRound((r) => r + 1);
    refetch();
  }, [refetch]);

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
        onRestart={handleRefresh}
        onNearEnd={fetchMore}
        isLoadingMore={isFetchingMore}
      />
    );

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      {content}
      {banner ? (
        <Banner
          testID={banner.kind === 'match' ? 'discover-match-banner' : 'discover-error-banner'}
          title={banner.kind === 'match' ? t('discover.match.title') : t(banner.messageKey)}
          message={banner.kind === 'match' ? t('discover.match.body') : undefined}
          onDismiss={() => setBanner(null)}
          style={[styles.banner, { margin: spacing.md }]}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  banner: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
