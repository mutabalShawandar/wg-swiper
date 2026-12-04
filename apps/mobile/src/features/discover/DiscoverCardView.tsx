import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Chip, Photo, Text, useTheme } from '@/ui';
import { formatMonthYear } from './format';
import type { DiscoverCard } from './types';

type Props = { card: DiscoverCard };

/** Static presentation of one Discover card (seeker profile or room listing). */
export function DiscoverCardView({ card }: Props) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const place = card.district
    ? t('discover.card.place', { district: card.district, city: card.city })
    : card.city;
  const month = (iso: string) => formatMonthYear(iso, i18n.language);

  const isSeeker = card.kind === 'seeker';
  const heading = isSeeker ? `${card.displayName}, ${card.age}` : card.title;
  const photoLabel = isSeeker
    ? t('discover.card.photoSeeker', { name: card.displayName })
    : t('discover.card.photoListing', { title: card.title });

  const facts = isSeeker
    ? [
        t('discover.card.budget', { amount: card.budgetMax }),
        t('discover.card.moveIn', { date: month(card.moveInFrom) }),
      ]
    : [
        t('discover.card.rentWarm', { amount: card.rentWarm }),
        ...(card.rentCold ? [t('discover.card.rentCold', { amount: card.rentCold })] : []),
        t('discover.card.roomSize', { size: card.roomSize }),
        `${t(`discover.wgType.${card.wgType}`)} · ${t('discover.card.wgSize', { count: card.wgSize })}`,
        t('discover.card.availableFrom', { date: month(card.availableFrom) }),
      ];
  const text = isSeeker ? card.bio : card.description;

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
              <Chip key={tag} label={t(`discover.tags.${tag}`)} />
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
