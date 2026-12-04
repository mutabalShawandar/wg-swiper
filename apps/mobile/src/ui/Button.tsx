import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { minTouchTarget, useTheme, type Colors } from './theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type BaseProps = {
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
  style?: ViewStyle;
  accessibilityHint?: string;
};

type TextButtonProps = BaseProps & {
  variant?: 'primary' | 'secondary';
  label: string;
  /** Defaults to `label`. */
  accessibilityLabel?: string;
  icon?: IconName;
};

type IconButtonProps = BaseProps & {
  variant: 'icon';
  icon: IconName;
  /** Required: icon-only buttons have no visible text for screen readers. */
  accessibilityLabel: string;
  /** Background / icon color tokens for tinted icon buttons (e.g. like/pass). */
  tone?: { background: keyof Colors; foreground: keyof Colors };
  size?: number;
};

export type ButtonProps = TextButtonProps | IconButtonProps;

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

export function Button(props: ButtonProps) {
  const { colors, spacing, radii } = useTheme();
  const { onPress, disabled, loading, testID, style, accessibilityHint } = props;
  const inactive = disabled || loading;

  let content: ReactNode;
  let container: ViewStyle;
  if (props.variant === 'icon') {
    const size = Math.max(props.size ?? 56, minTouchTarget);
    const bg = colors[props.tone?.background ?? 'surface'];
    const fg = colors[props.tone?.foreground ?? 'text'];
    container = {
      width: size,
      height: size,
      borderRadius: radii.pill,
      backgroundColor: bg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    };
    content = loading ? (
      <ActivityIndicator color={fg} />
    ) : (
      <Ionicons name={props.icon} size={size * 0.45} color={fg} />
    );
  } else {
    const primary = (props.variant ?? 'primary') === 'primary';
    const fg: keyof Colors = primary ? 'onPrimary' : 'text';
    container = {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      backgroundColor: primary ? colors.primary : colors.surface,
      borderWidth: primary ? 0 : 1,
      borderColor: colors.border,
      flexDirection: 'row',
      gap: spacing.sm,
    };
    content = loading ? (
      <ActivityIndicator color={colors[fg]} />
    ) : (
      <View style={styles.row}>
        {props.icon ? <Ionicons name={props.icon} size={20} color={colors[fg]} /> : null}
        <Text variant="label" color={fg}>
          {props.label}
        </Text>
      </View>
    );
  }

  const label =
    props.variant === 'icon' ? props.accessibilityLabel : (props.accessibilityLabel ?? props.label);

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      testID={testID}
      hitSlop={HIT_SLOP}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        container,
        { opacity: inactive ? 0.5 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
