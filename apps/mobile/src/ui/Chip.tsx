import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { useTheme } from './theme';

export type ChipProps = { label: string; testID?: string };

/** Non-interactive tag (e.g. lifestyle tags). Read as plain text by screen readers. */
export function Chip({ label, testID }: ChipProps) {
  const { colors, spacing, radii } = useTheme();
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[
        styles.chip,
        {
          backgroundColor: colors.chip,
          borderRadius: radii.pill,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
        },
      ]}
    >
      <Text variant="caption" color="onChip">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ chip: { alignSelf: 'flex-start' } });
