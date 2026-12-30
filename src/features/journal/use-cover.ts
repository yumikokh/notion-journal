import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { removeCover, setDayCover } from '@/features/notion/journal-api';
import { getNotionClient, withDaily } from '@/features/notion/session';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import { queryKeys } from '@/lib/query-keys';

function setCachedCover(queryClient: QueryClient, date: string, coverUrl: string | null): void {
  queryClient.setQueryData<TodayEntrySnapshot>(queryKeys.day(date), (day) =>
    day ? { ...day, coverUrl } : day,
  );
  queryClient.setQueryData<MonthEntry[]>(queryKeys.month(date.slice(0, 7)), (entries) =>
    withCover(entries, date, coverUrl),
  );
}

/** Set one entry's cover, leaving the list alone when it isn't in there. */
export function withCover(
  entries: MonthEntry[] | undefined,
  date: string,
  coverUrl: string | null,
): MonthEntry[] | undefined {
  return entries?.map((entry) => (entry.date === date ? { ...entry, coverUrl } : entry));
}

function base64ToBytes(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

/**
 * Upload a photo as the day's page cover. Photos are the one write that
 * isn't queued: they are large, picked deliberately, and easy to pick again.
 */
export function useSetCover(date: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ base64 }: { base64: string; uri: string }) =>
      withDaily((client, daily) =>
        setDayCover(client, daily, date, {
          bytes: base64ToBytes(base64),
          filename: `cover-${date}.jpg`,
          mimeType: 'image/jpeg',
        }),
      ),
    onSuccess: (pageId, { uri }) => {
      // Notion doesn't return the hosted URL, so show the local file until
      // the next refetch replaces it.
      queryClient.setQueryData<TodayEntrySnapshot>(queryKeys.day(date), (day) =>
        day ? { ...day, notionPageId: pageId } : day,
      );
      setCachedCover(queryClient, date, uri);
    },
  });
}

export function useRemoveCover(date: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (pageId: string) => removeCover(await getNotionClient(), pageId),
    onSuccess: () => setCachedCover(queryClient, date, null),
  });
}
