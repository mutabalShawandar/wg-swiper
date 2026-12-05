import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from './Text';
import { useTheme } from './theme';

export type BannerProps = {
  title: string;
  message?: string;
  /** Omit to render a non-dismissible notice. */
  onDismiss?: () => void;
  testID?: string;
  /** E.g. positioning as an overlay; merged after the component's own layout/color styles. */
  style?: StyleProp<ViewStyle>;
};

/**
 * Transient overlay notice (e.g. "new match"). Callers that want it to go away on its own should
 * also set a timer; this component only renders, it doesn't auto-hide.
 */
export function Banner({ title, message, onDismiss, testID, style }: BannerProps) {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        { backgroundColor: colors.overlay, borderRadius: radii.lg, padding: spacing.md },
        style,
      ]}
    >
      <View style={[styles.row, { gap: spacing.md }]}>
        <View style={styles.text}>
          <Text variant="label" color="onOverlay">
            {title}
          </Text>
          {message ? (
            <Text color="onOverlay" variant="caption" style={styles.message}>
              {message}
            </Text>
          ) : null}
        </View>
        {onDismiss ? (
          <Pressable
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel={t('common.dismiss')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text variant="label" color="onOverlay">
              ✕
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  text: { flex: 1 },
  message: { marginTop: 2 },
});
