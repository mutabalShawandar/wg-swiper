import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Chip, Photo, Text, useTheme } from '@/ui';
import { useLifestyleTags } from '@/features/profile';
import { formatMonthYear } from './format';
import type { DiscoverCard } from './types';

type Props = { card: DiscoverCard };

/** Static presentation of one Discover card (seeker profile or room listing). */
export function DiscoverCardView({ card }: Props) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  // Lifestyle tag labels come from the DB catalog (`lifestyle_tags.label_de`/`label_en`), not an
  // app-side i18n dictionary -- same pattern as `@/features/profile`'s `TagPicker`. A slug the
  // catalog doesn't (yet) know about just falls back to itself rather than disappearing.
  const tagCatalog = useLifestyleTags();
  const tagLabel = (slug: string) => {
    const entry = tagCatalog.data?.find((tg) => tg.slug === slug);
    if (!entry) return slug;
    return i18n.language === 'en' ? entry.label_en : entry.label_de;
  };
  const place = card.district
    ? t('discover.card.place', { district: card.district, city: card.city })
    : card.city;
  const month = (iso: string) => formatMonthYear(iso, i18n.language);

  let heading: string;
  let photoLabel: string;
  let facts: string[];
  let text: string | undefined;
  if (card.kind === 'seeker') {
    heading = `${card.displayName}, ${card.age}`;
    photoLabel = t('discover.card.photoSeeker', { name: card.displayName });
    facts = [
      t('discover.card.budget', { amount: card.budgetMax }),
      t('discover.card.moveIn', { date: month(card.moveInFrom) }),
    ];
    text = card.bio;
  } else {
    // A listing card has no title (`wg_type` has no such column, see `types.ts`); its heading is
    // synthesized from the WG type and place instead.
    const listingHeading = t('discover.card.listingHeading', {
      wgType: t(`wgType.${card.wgType}`),
      place: card.district ?? card.city,
    });
    heading = listingHeading;
    photoLabel = t('discover.card.photoListing', { heading: listingHeading });
    facts = [
      t('discover.card.rentWarm', { amount: card.rentWarm }),
      ...(card.rentCold ? [t('discover.card.rentCold', { amount: card.rentCold })] : []),
      t('discover.card.roomSize', { size: card.roomSize }),
      `${t(`wgType.${card.wgType}`)} · ${t('discover.card.wgSize', { count: card.wgSize })}`,
      t('discover.card.availableFrom', { date: month(card.availableFrom) }),
    ];
    text = card.description;
  }
  const isSeeker = card.kind === 'seeker';

  return (
    <Card padded={false} style={styles.card} testID={`discover-card-${card.id}`}>
      <View style={styles.photo}>
        <Photo uri={card.photos[0]} accessibilityLabel={photoLabel} />
      </View>
      <View style={{ padding: spacing.md, gap: spacing.xs }}>
        <Text variant="caption" color="textMuted">
          {t(isSeeker ? 'discover.card.kindSeeker' : 'discover.card.kindListing')}
        </Text>
        <Text variant="title" accessibilityRole="header" numberOfLines={2}>
          {heading}
        </Text>
        <Text variant="body" color="textMuted">
          {place}
        </Text>
        {facts.map((f) => (
          <Text key={f} variant="label">
            {f}
          </Text>
        ))}
        {text ? (
          <Text variant="body" numberOfLines={3} style={{ marginTop: spacing.xs }}>
            {text}
          </Text>
        ) : null}
        {card.tags.length > 0 ? (
          <View style={[styles.tags, { gap: spacing.xs, marginTop: spacing.sm }]}>
            {card.tags.map((tag) => (
              <Chip key={tag} label={tagLabel(tag)} />
            ))}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1 },
  photo: { flex: 1, minHeight: 160 },
  tags: { flexDirection: 'row', flexWrap: 'wrap' },
});
