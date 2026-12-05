import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Banner, Button, Text, useTheme } from '@/ui';

type Kind = 'terms' | 'privacy';

// Issue #22: these are DRAFT texts written for this app, not a reviewed legal document -- see
// the banner below and the PR description. Section keys per kind live in i18n (`legal.<kind>.
// sections.*`); this list only controls render order.
const SECTION_KEYS: Record<Kind, readonly string[]> = {
  terms: [
    'scope',
    'eligibility',
    'accountAndConduct',
    'safetyAndModeration',
    'termination',
    'liability',
    'changes',
    'contact',
  ],
  privacy: ['controller', 'dataCollected', 'purpose', 'legalBasis', 'retention', 'rights', 'contact'],
};

/** Read-only full text for one legal document. Reachable from sign-up and the consent screen. */
export function LegalDocumentScreen({ kind }: { kind: Kind }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, spacing } = useTheme();

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <Text variant="title" accessibilityRole="header">
          {t(`legal.${kind}.title`)}
        </Text>
        <Text color="textMuted">{t(`legal.${kind}.versionLabel`)}</Text>
        <Banner title={t('legal.common.draftTitle')} message={t('legal.common.draftNotice')} />
        {SECTION_KEYS[kind].map((section) => (
          <View key={section} style={{ gap: spacing.xs }}>
            <Text variant="label" accessibilityRole="header">
              {t(`legal.${kind}.sections.${section}.heading`)}
            </Text>
            <Text>{t(`legal.${kind}.sections.${section}.body`)}</Text>
          </View>
        ))}
        <Button
          variant="secondary"
          label={t('common.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

export const TermsScreen = () => <LegalDocumentScreen kind="terms" />;
export const PrivacyScreen = () => <LegalDocumentScreen kind="privacy" />;

const styles = StyleSheet.create({ flex: { flex: 1 } });
