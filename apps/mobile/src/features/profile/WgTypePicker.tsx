import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, Text, useTheme } from '@/ui';
import { WG_TYPES, type WgType } from './constants';

type Props = {
  selected: WgType[];
  onChange: (types: WgType[]) => void;
};

/** Multi-select WG-type preference; empty selection means "any" (matches `seeker_prefs` default). */
export function WgTypePicker({ selected, onChange }: Props) {
  const { t } = useTranslation();
  const { spacing } = useTheme();

  const toggle = (type: WgType) => {
    onChange(selected.includes(type) ? selected.filter((s) => s !== type) : [...selected, type]);
  };

  return (
    <View style={[styles.wrap, { gap: spacing.xs }]} accessibilityLabel={t('profile.wgType.label')}>
      {WG_TYPES.map((type) => (
        <Chip
          key={type}
          testID={`wg-type-${type}`}
          label={t(`wgType.${type}`)}
          selected={selected.includes(type)}
          onPress={() => toggle(type)}
        />
      ))}
      {selected.length === 0 ? (
        <Text variant="caption" color="textMuted">
          {t('profile.wgType.anyHint')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
