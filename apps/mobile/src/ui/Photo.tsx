import { useState } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from './theme';

export type PhotoProps = {
  /** Image URI; a placeholder is shown when missing or when loading fails. */
  uri?: string | null;
  /** Describes the image for screen readers. */
  accessibilityLabel: string;
  /** `avatar` is a circle of `size`; `photo` fills its container. */
  shape?: 'photo' | 'avatar';
  size?: number;
  style?: ViewStyle;
  testID?: string;
};

export function Photo({
  uri,
  accessibilityLabel,
  shape = 'photo',
  size = 48,
  style,
  testID,
}: PhotoProps) {
  const { colors, radii } = useTheme();
  const [failed, setFailed] = useState(false);
  const frame: ViewStyle =
    shape === 'avatar'
      ? { width: size, height: size, borderRadius: radii.pill }
      : { width: '100%', height: '100%' };
  const showImage = !!uri && !failed;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[styles.frame, frame, { backgroundColor: colors.placeholder }, style]}
    >
      {showImage ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Ionicons
          testID={testID ? `${testID}-placeholder` : undefined}
          name={shape === 'avatar' ? 'person' : 'image-outline'}
          size={shape === 'avatar' ? size * 0.5 : 64}
          color={colors.onPlaceholder}
        />
      )}
    </View>
  );
}

/** Circular avatar with placeholder. */
export function Avatar(props: Omit<PhotoProps, 'shape'>) {
  return <Photo {...props} shape="avatar" />;
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
