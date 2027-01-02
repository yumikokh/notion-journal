import { useRouter, type Href } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';

import { toDateKey } from '@/lib/date';

import type { ReminderData } from './scheduler';

/**
 * Foreground display + tap routing for reminder notifications.
 *
 * - `setNotificationHandler` makes reminders show as a banner even when
 *   the app is already in the foreground (default behavior is to swallow
 *   foreground notifications — surprising for a journaling app).
 * - Tapping one opens the screen it is asking about: today's timeline, a
 *   past day on the calendar, or the weekly reflection.
 * - We also check `getLastNotificationResponseAsync` to handle the
 *   cold-start case (app was killed when the user tapped the notification).
 */

let handlerInstalled = false;

function installForegroundHandler(): void {
  if (handlerInstalled) return;
  handlerInstalled = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function extractReminder(
  response: Notifications.NotificationResponse | null,
): Pick<ReminderData, 'reminderKind' | 'dateKey'> | null {
  const data = response?.notification.request.content.data as Partial<ReminderData> | undefined;
  if (data?.kind !== 'reminder' || typeof data.dateKey !== 'string') return null;
  return { reminderKind: data.reminderKind ?? 'daily', dateKey: data.dateKey };
}

/** Where a tapped reminder leads. */
export function reminderHref(
  reminder: Pick<ReminderData, 'reminderKind' | 'dateKey'>,
  todayKey: string,
): Href {
  if (reminder.reminderKind === 'weekly') return '/reflect';
  if (reminder.dateKey === todayKey) return '/';
  return { pathname: '/calendar', params: { date: reminder.dateKey } };
}

export function useNotificationTap(): void {
  const router = useRouter();

  useEffect(() => {
    installForegroundHandler();

    let cancelled = false;

    const open = (response: Notifications.NotificationResponse | null) => {
      const reminder = extractReminder(response);
      if (reminder) router.navigate(reminderHref(reminder, toDateKey(new Date())));
    };

    // Cold start: was the app launched by tapping a reminder?
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!cancelled) open(response);
    });

    // Warm taps: the app was already running.
    const sub = Notifications.addNotificationResponseReceivedListener(open);

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [router]);
}
