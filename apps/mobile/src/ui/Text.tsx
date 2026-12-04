import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { useTheme, type Colors, type TypographyVariant } from './theme';

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  /** Theme color token; defaults to `text`. */
  color?: keyof Colors;
};

/** Themed text. Font scaling stays on so the OS dynamic-type setting is respected. */
export function Text({
  variant = 'body',
  color = 'text',
  style,
  allowFontScaling = true,
  ...rest
}: TextProps) {
  const { colors, typography } = useTheme();
  return (
    <RNText
      allowFontScaling={allowFontScaling}
      style={[typography[variant], { color: colors[color] }, style]}
      {...rest}
    />
  );
}
