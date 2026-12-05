import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, Text, useTheme } from '@/ui';
import { useLifestyleTags } from './hooks';

type Props = {
  selected: string[];
  onChange: (slugs: string[]) => void;
};

/** Multi-select lifestyle tags; labels come straight from the catalog's `label_de`/`label_en`. */
export function TagPicker({ selected, onChange }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const tags = useLifestyleTags();

  const toggle = (slug: string) => {
    onChange(selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug]);
  };

  if (tags.isLoading) {
    return <ActivityIndicator color={colors.primary} accessibilityLabel={t('profile.loading')} />;
  }
  if (tags.isError || !tags.data) {
    return (
      <Text color="primary" accessibilityRole="alert">
        {t('profile.tags.loadError')}
      </Text>
    );
  }
  if (tags.data.length === 0) {
    return <Text color="textMuted">{t('profile.tags.empty')}</Text>;
  }

  const label = (tag: (typeof tags.data)[number]) =>
    i18n.language === 'en' ? tag.label_en : tag.label_de;

  return (
    <View style={[styles.wrap, { gap: spacing.xs }]} accessibilityLabel={t('profile.tags.label')}>
      {tags.data.map((tag) => (
        <Chip
          key={tag.slug}
          testID={`tag-${tag.slug}`}
          label={label(tag)}
          selected={selected.includes(tag.slug)}
          onPress={() => toggle(tag.slug)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: 'row', flexWrap: 'wrap' } });
