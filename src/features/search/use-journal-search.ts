import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { useOutbox } from '@/features/outbox/instance';
import { currentStore } from '@/features/storage/current-store';
import type { FindCursor, ReadProgress } from '@/features/storage/journal-store';
import { useJournalHome } from '@/features/storage/use-journal-home';
import { useSettled } from '@/hooks/use-settled';
import { queryKeys } from '@/lib/query-keys';

import { findTexts, searchableTexts, searchTerms } from './find';

/** Coming back to the search within this time doesn't ask Notion again. */
const FRESH_MS = 5 * 60_000;

/**
 * Days read each time the search is opened, and when asked to go further
 * back. At Notion's pace that is about ten seconds and about forty.
 */
const DAYS_PER_VISIT = 30;
const DAYS_ON_REQUEST = 100;

/** What arrives during a long read becomes searchable every so many days. */
const SHOW_EVERY = 15;

/** Typing has to pause this long before Notion is asked. */
const TYPING_MS = 500;

/**
 * Everything written, searched for the words of `query`. What this device
 * knows is looked through as the words are typed. Where it doesn't know
 * everything, Notion looks through the columns of all the rest, which takes
 * one request a database however many years there are.
 *
 * Nothing happens until the search is opened (`open`).
 */
export function useJournalSearch(query: string, open: boolean) {
  const queryClient = useQueryClient();
  const home = useJournalHome() ?? 'notion';
  const { operations } = useOutbox();
  const showNew = () => queryClient.invalidateQueries({ queryKey: queryKeys.searchTexts(home) });

  const known = useQuery({
    queryKey: queryKeys.searchTexts(home),
    queryFn: async () => (await currentStore()).readTexts(),
    enabled: open,
    // Other screens add to it, and looking costs next to nothing.
    staleTime: 0,
    networkMode: 'always',
  });
  const complete = known.data?.complete ?? false;

  const refresh = useQuery({
    queryKey: queryKeys.searchRefresh(home),
    queryFn: async () => {
      try {
        await (await currentStore()).refreshTexts({ days: DAYS_PER_VISIT });
      } finally {
        await showNew();
      }
      return true;
    },
    // After the first look at what is here: news that come while that is still
    // going on would be missed.
    enabled: open && known.isFetched,
    staleTime: FRESH_MS,
  });

  const words = useSettled(query.trim(), TYPING_MS);
  const settled = words === query.trim();
  const inNotion = useInfiniteQuery({
    queryKey: queryKeys.searchFound(home, words.split(/\s+/)),
    queryFn: async ({ pageParam, queryKey: [, , , wanted] }) => {
      const next = await (await currentStore()).findTexts(wanted, pageParam);
      await showNew();
      return next;
    },
    initialPageParam: null as FindCursor | null,
    getNextPageParam: (next) => next,
    enabled: open && words !== '' && known.isSuccess && !complete,
    staleTime: FRESH_MS,
  });

  const [progress, setProgress] = useState<ReadProgress | null>(null);
  const readMore = useMutation({
    mutationFn: async () => {
      let shown = 0;
      try {
        await (
          await currentStore()
        ).refreshTexts({
          days: DAYS_ON_REQUEST,
          onProgress: (now) => {
            setProgress(now);
            if (now.done - shown < SHOW_EVERY) return;
            shown = now.done;
            void showNew();
          },
        });
      } finally {
        setProgress(null);
        await showNew();
      }
    },
  });

  const terms = useMemo(() => searchTerms(query), [query]);
  const texts = useMemo(
    () => searchableTexts(known.data?.texts ?? [], operations),
    [known.data, operations],
  );
  const results = useMemo(() => findTexts(texts, terms), [texts, terms]);

  const failed = [refresh, inNotion].filter((read) => read.isError && !read.isFetching);
  return {
    terms,
    results,
    hasTexts: texts.length > 0,
    /** There are more results further back. */
    hasMore: !complete && inNotion.hasNextPage,
    showMore: () => {
      if (inNotion.hasNextPage && !inNotion.isFetching) void inNotion.fetchNextPage();
    },
    /** More results may be about to appear. */
    searching:
      known.isLoading ||
      (texts.length === 0 && refresh.isFetching) ||
      (!complete && terms.length > 0 && (!settled || inNotion.isFetching)),
    /** Only the columns of this day and the ones before have been looked through. */
    unreadUpTo: known.data?.unreadUpTo ?? null,
    readMore: { start: () => readMore.mutate(), busy: readMore.isPending, progress },
    error: failed[0]?.error ?? (readMore.isPending ? null : readMore.error),
    retry: () => {
      readMore.reset();
      for (const read of failed) void read.refetch();
    },
  };
}
