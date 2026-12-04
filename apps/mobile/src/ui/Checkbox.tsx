import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { minTouchTarget, useTheme } from './theme';

export type CheckboxProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Already translated error text. */
  error?: string;
  testID?: string;
};

/** Whole row is the touch target (>= minTouchTarget) and reads as one checkbox. */
export function Checkbox({ label, checked, onChange, error, testID }: CheckboxProps) {
  const { colors, spacing, radii } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Pressable
        testID={testID}
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked }}
        accessibilityHint={error}
        style={[styles.row, { gap: spacing.sm }]}
      >
        <View
          style={[
            styles.box,
            {
              borderRadius: radii.sm,
              borderColor: error ? colors.primary : colors.textMuted,
              backgroundColor: checked ? colors.primary : 'transparent',
            },
          ]}
        >
          {checked ? <Ionicons name="checkmark" size={18} color={colors.onPrimary} /> : null}
        </View>
        <Text style={styles.label}>{label}</Text>
      </Pressable>
      {error ? (
        <Text variant="caption" color="primary" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: minTouchTarget },
  box: { width: 24, height: 24, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1 },
});
