import { useTranslation } from 'react-i18next';
import { Button } from '@/ui';

export function SendButton({ onPress, loading }: { onPress: () => void; loading: boolean }) {
  const { t } = useTranslation();
  return (
    <Button
      variant="icon"
      icon="send"
      accessibilityLabel={t('chat.input.send')}
      onPress={onPress}
      loading={loading}
      size={minTouchTargetSize}
    />
  );
}

/** Matches the surrounding input row height instead of the icon-button default. */
const minTouchTargetSize = 48;
