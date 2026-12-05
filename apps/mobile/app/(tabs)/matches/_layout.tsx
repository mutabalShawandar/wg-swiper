import { Stack } from 'expo-router';

/**
 * Nested stack for the "matches" tab: the list, then a pushed thread screen. `index` hides its
 * own header because the Tab navigator already shows one ("Matches", from `(tabs)/_layout.tsx`);
 * `[matchId]` hides that outer tab header instead (see its route file) and shows this Stack's own
 * header (back button + the other person's name) so the title can change per thread.
 */
export default function MatchesLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[matchId]" />
    </Stack>
  );
}
