import { Stack } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';

/** The search tab needs a navigation bar of its own for the system's search field. */
export default function SearchLayout() {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{
        headerTransparent: true,
        headerTintColor: theme.text,
        headerTitleStyle: { color: theme.text },
        contentStyle: { backgroundColor: theme.background },
      }}>
      <Stack.Screen name="search" options={{ title: '検索' }} />
    </Stack>
  );
}
