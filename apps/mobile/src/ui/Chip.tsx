import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { minTouchTarget, useTheme } from './theme';

export type ChipProps = {
  label: string;
  testID?: string;
  /** Omit for a read-only tag (e.g. a card's lifestyle tags). Pass it to make the chip a toggle. */
  onPress?: () => void;
  /** Only meaningful together with `onPress`. */
  selected?: boolean;
};

/**
 * Tag pill. Read-only (plain text for screen readers) unless `onPress` is given, in which case
 * it becomes an accessible toggle button (e.g. lifestyle-tag or WG-type pickers).
 */
export function Chip({ label, testID, onPress, selected }: ChipProps) {
  const { colors, spacing, radii } = useTheme();
  const background = selected ? colors.primary : colors.chip;
  const foreground: 'onPrimary' | 'onChip' = selected ? 'onPrimary' : 'onChip';

  if (!onPress) {
    return (
      <View
        testID={testID}
        accessible
        accessibilityRole="text"
        accessibilityLabel={label}
        style={[
          styles.chip,
          {
            backgroundColor: background,
            borderRadius: radii.pill,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.xs,
          },
        ]}
      >
        <Text variant="caption" color={foreground}>
          {label}
        </Text>
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: !!selected }}
      style={[
        styles.chip,
        styles.pressable,
        {
          backgroundColor: background,
          borderRadius: radii.pill,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
        },
      ]}
    >
      <Text variant="caption" color={foreground}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start' },
  pressable: { minHeight: minTouchTarget, justifyContent: 'center' },
});
