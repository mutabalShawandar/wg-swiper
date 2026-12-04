import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTranslation } from 'react-i18next';
import { Text, useTheme } from '@/ui';
import type { SwipeDirection } from './types';

/** Fraction of the screen width the card must travel to count as a swipe. */
const DISTANCE_THRESHOLD = 0.3;
/** Horizontal fling speed (pt/s) that commits a swipe even below the distance threshold. */
const VELOCITY_THRESHOLD = 800;
const MAX_ROTATION_DEG = 12;

type Props = {
  children: ReactNode;
  onSwipe: (direction: SwipeDirection) => void;
  /** Skip fly-out/spring animations and rotation (OS "reduce motion"). */
  reduceMotion: boolean;
};

/**
 * Wraps the top card with a horizontal pan: right = like, left = pass. Each instance owns its
 * own shared values, so the deck can key it by card id and the next card starts centered.
 */
export function SwipeableCard({ children, onSwipe, reduceMotion }: Props) {
  const { width } = useWindowDimensions();
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const threshold = width * DISTANCE_THRESHOLD;

  const pan = usePanGesture({
    // Only claim horizontal drags so vertical scrolling inside the card keeps working.
    activeOffsetX: [-12, 12],
    failOffsetY: [-24, 24],
    onUpdate: (e) => {
      'worklet';
      x.value = e.translationX;
      y.value = reduceMotion ? 0 : e.translationY * 0.2;
    },
    onDeactivate: (e) => {
      'worklet';
      const flungRight = e.velocityX > VELOCITY_THRESHOLD && x.value > 0;
      const flungLeft = e.velocityX < -VELOCITY_THRESHOLD && x.value < 0;
      const direction: SwipeDirection | null =
        x.value > threshold || flungRight
          ? 'like'
          : x.value < -threshold || flungLeft
            ? 'pass'
            : null;

      if (direction === null) {
        x.value = reduceMotion ? 0 : withSpring(0);
        y.value = reduceMotion ? 0 : withSpring(0);
        return;
      }
      if (reduceMotion) {
        scheduleOnRN(onSwipe, direction);
        return;
      }
      const target = (direction === 'like' ? 1 : -1) * width * 1.5;
      x.value = withTiming(target, { duration: 220 }, (finished) => {
        if (finished) scheduleOnRN(onSwipe, direction);
      });
    },
  });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      {
        rotate: reduceMotion
          ? '0deg'
          : `${interpolate(x.value, [-width, 0, width], [-MAX_ROTATION_DEG, 0, MAX_ROTATION_DEG], Extrapolation.CLAMP)}deg`,
      },
    ],
  }));
  const likeHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [0, threshold], [0, 1], Extrapolation.CLAMP),
  }));
  const passHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [-threshold, 0], [1, 0], Extrapolation.CLAMP),
  }));

  const hintBase = {
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    top: spacing.lg,
  };

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[StyleSheet.absoluteFill, cardStyle]}>
        {children}
        {/* Visual-only drag feedback; screen readers use the like/pass buttons instead. */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          <Animated.View
            style={[
              styles.hint,
              hintBase,
              { left: spacing.lg, backgroundColor: colors.like },
              likeHintStyle,
            ]}
          >
            <Text variant="subtitle" color="onLike">
              {t('discover.hint.like')}
            </Text>
          </Animated.View>
          <Animated.View
            style={[
              styles.hint,
              hintBase,
              { right: spacing.lg, backgroundColor: colors.pass },
              passHintStyle,
            ]}
          >
            <Text variant="subtitle" color="onPass">
              {t('discover.hint.pass')}
            </Text>
          </Animated.View>
        </View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ hint: { position: 'absolute' } });
