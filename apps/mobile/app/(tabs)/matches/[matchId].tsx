import { useEffect } from 'react';
import { Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { ThreadScreen } from '@/features/chat';

export default function MatchThreadRoute() {
  const { matchId, otherName } = useLocalSearchParams<{
    matchId: string;
    otherName?: string;
  }>();
  const navigation = useNavigation();
  const title = otherName ?? '';

  // Hide the Tab navigator's own header (static "Matches" title) for this one screen only, so
  // only this Stack's header (back button + the match's name, set below) shows. Restored on
  // unmount so the list screen's tab header reappears.
  useEffect(() => {
    const parent = navigation.getParent();
    parent?.setOptions({ headerShown: false });
    return () => parent?.setOptions({ headerShown: true });
  }, [navigation]);

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ThreadScreen matchId={matchId} otherName={title} />
    </>
  );
}
