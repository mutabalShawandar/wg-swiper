import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Text, useTheme } from '@/ui';
import { FormError } from './components';
import { useSocialSignIn } from './hooks';
import type { SocialProvider } from './social';

// Apple sign-in removed, see social.ts; Google is the only social provider for now.
const OFFERED: SocialProvider[] = ['google'];

const ICONS = { google: 'logo-google' } as const;

type Props = {
  /** Return false to block the flow (e.g. consents missing on sign-up). */
  canStart?: () => boolean;
};

export function SocialButtons({ canStart }: Props) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const social = useSocialSignIn();
  const providers = OFFERED;
  if (providers.length === 0) return null;

  return (
    <View style={{ gap: spacing.sm }}>
      <Text color="textMuted" style={{ textAlign: 'center' }}>
        {t('auth.social.divider')}
      </Text>
      {providers.map((provider) => (
        <Button
          key={provider}
          variant="secondary"
          icon={ICONS[provider]}
          label={t(`auth.social.${provider}`)}
          testID={`social-${provider}`}
          loading={social.isPending && social.variables === provider}
          disabled={social.isPending}
          onPress={() => {
            if (canStart && !canStart()) return;
            social.mutate(provider);
          }}
        />
      ))}
      <FormError error={social.error} />
    </View>
  );
}
