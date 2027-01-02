import { useQuery } from '@tanstack/react-query';

import { nextDateKey, parseDateKey } from '@/lib/date';
import { invokeGoogleCalendarList, type CalendarEvent } from '@/lib/supabase';

import { isGoogleConnected, useGoogleConnection } from './use-google-connection';

/**
 * Build the [00:00 of `startKey`, 00:00 after `endKey`) local-time range as
 * ISO 8601 with offset, ready for Google Calendar's `timeMin` / `timeMax`.
 */
export function buildRangeIso(
  startKey: string,
  endKey: string,
): { timeMin: string; timeMax: string } {
  return {
    timeMin: parseDateKey(startKey).toISOString(),
    timeMax: parseDateKey(nextDateKey(endKey)).toISOString(),
  };
}

async function fetchEvents(startKey: string, endKey: string): Promise<CalendarEvent[]> {
  return (await invokeGoogleCalendarList(buildRangeIso(startKey, endKey))).events;
}

/** One day's events outside of React; none when no calendar is connected. */
export async function readDayEvents(dateKey: string): Promise<CalendarEvent[]> {
  return (await isGoogleConnected()) ? fetchEvents(dateKey, dateKey) : [];
}

/**
 * Calendar events from `startKey` through `endKey`. Gated on Google Calendar
 * being connected — until then no requests fire. Cached per range, so
 * reopening the same day or week reads from cache.
 */
export function useRangeEvents(startKey: string, endKey: string, enabled = true) {
  const { status } = useGoogleConnection();
  const connected = status.data?.connected === true;
  const query = useQuery<CalendarEvent[]>({
    queryKey: ['events', startKey, endKey],
    queryFn: () => fetchEvents(startKey, endKey),
    enabled: enabled && connected,
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
  return { ...query, connected };
}

export function useDayEvents(dateKey: string, enabled = true) {
  return useRangeEvents(dateKey, dateKey, enabled);
}
