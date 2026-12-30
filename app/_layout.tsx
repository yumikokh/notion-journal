import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useNotificationTap } from '@/features/notifications/use-notification-tap';
import { PaletteProvider } from '@/features/settings/palette-context';
import { useReminderSync } from '@/features/notifications/use-reminder-sync';
import { persistOptions, queryClient } from '@/lib/query-client';
import { ensureSignedIn } from '@/lib/supabase';

export default function RootLayout() {
  const colorScheme = useColorScheme();

  // Establish an (anonymous) Supabase session so Edge Functions can resolve
  // a per-user identity. Fire-and-forget: on failure the app keeps running
  // in legacy env-based single-user mode.
  useEffect(() => {
    void ensureSignedIn();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <NotificationsBridge />
        <PaletteProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
          </Stack>
          <StatusBar style="auto" />
        </ThemeProvider>
        </PaletteProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Hooks must live inside QueryClientProvider (useReminderSync reads the
 * client) so we extract a tiny child that does nothing visible.
 */
function NotificationsBridge() {
  useReminderSync();
  useNotificationTap();
  return null;
}
