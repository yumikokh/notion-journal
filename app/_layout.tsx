import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useAutoSummary } from '@/features/auto-summary/use-auto-summary';
import { useNotificationTap } from '@/features/notifications/use-notification-tap';
import { useReminderSync } from '@/features/notifications/use-reminder-sync';
import { useOutboxSync } from '@/features/outbox/instance';
import { useFinishWeek } from '@/features/reflect/use-finish-week';
import { PaletteProvider } from '@/features/settings/palette-context';
import { useSetupState } from '@/features/storage/use-journal-home';
import { useTheme } from '@/hooks/use-theme';
import { persistOptions, queryClient, retryFailedQueries } from '@/lib/query-client';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const setup = useSetupState();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <PaletteProvider>
          <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            {/* Reading the Keychain takes a moment; don't flash onboarding. */}
            {setup !== 'loading' && <Screens ready={setup === 'ready'} />}
            {setup === 'ready' && <BackgroundWork />}
            <StatusBar style="auto" />
          </ThemeProvider>
        </PaletteProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}

function Screens({ ready }: { ready: boolean }) {
  const theme = useTheme();
  // The system draws the bar, so its back button is real glass.
  const titled = (title: string) => ({
    title,
    headerShown: true,
    headerTransparent: true,
    headerTintColor: theme.text,
    headerTitleStyle: { color: theme.text },
    headerBackButtonDisplayMode: 'minimal' as const,
  });
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="journal-list" />
        <Stack.Screen name="design" options={titled('デザイン')} />
        <Stack.Screen name="writing-style" options={titled('文章の書き方')} />
        <Stack.Screen name="move-to-notion" />
      </Stack.Protected>
      <Stack.Protected guard={!ready}>
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}

/** App-wide jobs that only make sense once there is a journal. */
function BackgroundWork() {
  useOutboxSync();
  useReminderSync();
  useNotificationTap();
  useAutoSummary();
  useFinishWeek();

  const pathname = usePathname();
  useEffect(() => {
    void retryFailedQueries(queryClient);
  }, [pathname]);
  return null;
}
