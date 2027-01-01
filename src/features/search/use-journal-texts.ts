import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useOutbox } from '@/features/outbox/instance';
import { currentStore } from '@/features/storage/current-store';
import type { ReadProgress } from '@/features/storage/journal-store';
import { useJournalHome } from '@/features/storage/use-journal-home';
import { queryKeys } from '@/lib/query-keys';

import { searchableTexts } from './find';

/** Coming back to the search within this time doesn't ask Notion again. */
const FRESH_MS = 5 * 60_000;

/** During a long first read, what arrived becomes searchable every so many pages. */
const SHOW_EVERY = 15;

/**
 * Everything there is to search. What is on this device is there at once;
 * changes in Notion are read in the background from when the search is first
 * opened (`enabled`), since that can take a while the first time.
 */
export function useJournalTexts(enabled: boolean) {
  const queryClient = useQueryClient();
  const home = useJournalHome() ?? 'notion';
  const { operations } = useOutbox();

  const texts = useQuery({
    queryKey: queryKeys.searchTexts(home),
    queryFn: async () => (await currentStore()).readTexts(),
    enabled,
    networkMode: 'always',
  });

  const refresh = useQuery({
    queryKey: queryKeys.searchRefresh(home),
    queryFn: async () => {
      const queryKey = queryKeys.searchTexts(home);
      let shown = 0;
      try {
        await (await currentStore()).refreshTexts((progress) => {
          queryClient.setQueryData<ReadProgress | null>(queryKeys.searchProgress, progress);
          if (progress.done - shown < SHOW_EVERY) return;
          shown = progress.done;
          void queryClient.invalidateQueries({ queryKey });
        });
      } finally {
        queryClient.setQueryData<ReadProgress | null>(queryKeys.searchProgress, null);
        await queryClient.invalidateQueries({ queryKey });
      }
      return true;
    },
    // After the first look at what is here: news that come while that is still
    // going on would be missed.
    enabled: enabled && texts.isFetched,
    staleTime: FRESH_MS,
    // Each try goes on where the last one stopped.
    retry: 3,
  });

  const { data: progress } = useQuery<ReadProgress | null>({
    queryKey: queryKeys.searchProgress,
    queryFn: skipToken,
  });

  const searchable = useMemo(
    () => searchableTexts(texts.data ?? [], operations),
    [texts.data, operations],
  );
  return { texts: searchable, loading: texts.isLoading, refresh, progress: progress ?? null };
}
