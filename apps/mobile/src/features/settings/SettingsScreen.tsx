import { StyleSheet, View } from 'react-native';
import { SignOutButton } from '@/features/auth';
import { PlaceholderScreen, useTheme } from '@/ui';

export function SettingsScreen() {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <PlaceholderScreen titleKey="tabs.settings" />
      <View style={{ padding: spacing.lg }}>
        <SignOutButton />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
