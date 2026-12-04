import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { Text } from './Text';
import { minTouchTarget, useTheme } from './theme';

export type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Already translated error text, shown below the field and announced. */
  error?: string;
};

/** Labelled text input with an inline error. The label doubles as the accessibility label. */
export function TextField({ label, error, testID, ...rest }: TextFieldProps) {
  const { colors, spacing, radii, typography } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="label">{label}</Text>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={error}
        allowFontScaling
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          typography.body,
          {
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: error ? colors.primary : colors.border,
            borderRadius: radii.md,
            paddingHorizontal: spacing.md,
          },
        ]}
        {...rest}
      />
      {error ? (
        <Text
          variant="caption"
          color="primary"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: minTouchTarget, borderWidth: 1 },
});
