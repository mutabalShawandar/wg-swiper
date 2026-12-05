import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Button, useTheme } from '@/ui';
import { DiscoverCardView } from './DiscoverCardView';
import { DiscoverEmpty, DiscoverLoading } from './DiscoverStates';
import { SwipeableCard } from './SwipeableCard';
import type { DiscoverCard, SwipeDirection } from './types';

/** Fetch the next page once this many (or fewer) cards remain, so the deck rarely actually runs dry. */
const NEAR_END_THRESHOLD = 3;

export type SwipeDeckProps = {
  cards: DiscoverCard[];
  onLike: (card: DiscoverCard) => void;
  onPass: (card: DiscoverCard) => void;
  /** Shown as an action in the empty state when provided. */
  onRestart?: () => void;
  /** Called (repeatedly is fine; the caller should no-op if already fetching) once few cards remain. */
  onNearEnd?: () => void;
  /** Shows a loading state instead of the empty state while a next page is in flight. */
  isLoadingMore?: boolean;
};

// Used only for the like/pass buttons' accessibility labels ("Like {{name}}"); there's no host
// display name on a listing card (see `types.ts`), so its place stands in for a name.
function cardName(card: DiscoverCard) {
  return card.kind === 'seeker' ? card.displayName : card.district ?? card.city;
}

/**
 * Card stack: swipe the top card or use the like/pass buttons. The buttons commit instantly
 * (no fly-out), so they behave the same with reduce motion on and for screen-reader users.
 */
export function SwipeDeck({
  cards,
  onLike,
  onPass,
  onRestart,
  onNearEnd,
  isLoadingMore,
}: SwipeDeckProps) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  const top = cards[index];
  const next = cards[index + 1];
  const remaining = cards.length - index;

  useEffect(() => {
    if (onNearEnd && cards.length > 0 && remaining <= NEAR_END_THRESHOLD) onNearEnd();
  }, [remaining, cards.length, onNearEnd]);

  const commit = useCallback(
    (direction: SwipeDirection) => {
      if (!top) return;
      if (direction === 'like') onLike(top);
      else onPass(top);
      setIndex((i) => i + 1);
    },
    [top, onLike, onPass],
  );

  if (!top) return isLoadingMore ? <DiscoverLoading /> : <DiscoverEmpty onRestart={onRestart} />;

  const name = cardName(top);

  return (
    // The navigation root has no GestureHandlerRootView yet; a local one keeps the deck
    // self-contained (nesting is allowed if the root gets one later).
    <GestureHandlerRootView style={[styles.root, { padding: spacing.md, gap: spacing.md }]}>
      <View style={styles.stack}>
        {next ? (
          <View
            key={next.id}
            style={[StyleSheet.absoluteFill, styles.behind]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <DiscoverCardView card={next} />
          </View>
        ) : null}
        <SwipeableCard key={top.id} onSwipe={commit} reduceMotion={reduceMotion}>
          <DiscoverCardView card={top} />
        </SwipeableCard>
      </View>
      <View style={[styles.actions, { gap: spacing.xl }]}>
        <Button
          variant="icon"
          icon="close"
          size={64}
          tone={{ background: 'pass', foreground: 'onPass' }}
          accessibilityLabel={t('discover.actions.passLabel', { name })}
          accessibilityHint={t('discover.actions.swipeHint')}
          onPress={() => commit('pass')}
          testID="discover-pass"
        />
        <Button
          variant="icon"
          icon="heart"
          size={64}
          tone={{ background: 'like', foreground: 'onLike' }}
          accessibilityLabel={t('discover.actions.likeLabel', { name })}
          accessibilityHint={t('discover.actions.swipeHint')}
          onPress={() => commit('like')}
          testID="discover-like"
        />
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stack: { flex: 1 },
  behind: { transform: [{ scale: 0.96 }], opacity: 0.9 },
  actions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
});
