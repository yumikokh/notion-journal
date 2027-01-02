import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { emptySnapshot } from '@/features/notion/mapping';
import { withDaily } from '@/features/notion/session';
import { fetchDoneTasks, type DayTask } from '@/features/notion/tasks-api';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import { useNotionMapping } from '@/features/notion/use-notion-connection';
import { applyDayPatch } from '@/features/outbox/deliver';
import { useOutbox } from '@/features/outbox/instance';
import type { DayOperation, Operation, PostOperation } from '@/features/outbox/outbox';
import { currentStore } from '@/features/storage/current-store';
import { useJournalHome } from '@/features/storage/use-journal-home';
import { isFeeling } from '@/features/journal/feelings';
import { bodyHasPost, parseBody, postsToText, type Post } from '@/features/today/post';
import { queryKeys } from '@/lib/query-keys';

/** A post as the timeline shows it. */
export type DayPost = Post & {
  id: string;
  /** Set while the post is only on this device. */
  pending: PostOperation | null;
  /** Set when the post can be corrected and deleted here. */
  storedId?: string;
};

export type DayView = {
  entry: TodayEntrySnapshot;
  posts: DayPost[];
  /** Page content that isn't a post, as markdown. */
  rest: string;
};

/**
 * Lay what is still in the outbox over what Notion last told us. The cached
 * entry itself is never touched by pending writes, so there is nothing to
 * roll back when a delivery fails.
 */
export function mergeDay(
  date: string,
  server: TodayEntrySnapshot | undefined,
  operations: Operation[],
): DayView {
  const base = server ?? emptySnapshot(date);
  const entry = operations
    .filter((op): op is DayOperation => op.kind === 'day' && op.date === date)
    .reduce((day, op) => applyDayPatch(day, op.patch), base);

  const parsed = parseBody(base.bodyMarkdown);
  const posts = base.storedPosts?.map(({ id, ...post }) => ({ ...post, storedId: id })) ?? parsed.posts;
  const waiting = operations.filter(
    (op): op is PostOperation =>
      op.kind === 'post' &&
      op.date === date &&
      // Once a delivery has started, a refetch may already include the post.
      !(op.attempts > 0 && bodyHasPost(base.bodyMarkdown, op.post)),
  );
  return {
    entry,
    posts: [
      ...posts.map((post, index) => ({ ...post, id: `saved-${index}`, pending: null })),
      ...waiting.map((op) => ({ ...op.post, id: op.id, pending: op })),
    ],
    rest: parsed.rest,
  };
}

/** All text of a day, which is what its summary is made from. */
export function dayText({ posts, rest }: Pick<DayView, 'posts' | 'rest'>): string {
  return [postsToText(posts), rest].filter((text) => text.trim() !== '').join('\n\n');
}

/** A day as far as the calendar knows it: all but the page's text. */
export function fromMonth({ pageId, feeling, ...entry }: MonthEntry): TodayEntrySnapshot {
  return {
    ...entry,
    notionPageId: pageId,
    feeling: isFeeling(feeling) ? feeling : null,
    bodyMarkdown: '',
  };
}

/**
 * Everything the app knows about one day, including unsent writes. Until the
 * day itself has been read, or while `enabled` is false, that is the
 * calendar's copy; `query.data` tells the two apart.
 */
export function useDay(date: string, enabled = true) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.day(date),
    queryFn: async () => (await currentStore()).readDay(date),
    enabled,
  });
  const inMonth = queryClient
    .getQueryData<MonthEntry[]>(queryKeys.month(date.slice(0, 7)))
    ?.find((entry) => entry.date === date);
  const { operations } = useOutbox();
  const day = useMemo(
    () => mergeDay(date, query.data ?? (inMonth && fromMonth(inMonth)), operations),
    [date, query.data, inMonth, operations],
  );
  return { ...day, query };
}

/**
 * The finished ones among the tasks linked to a day (or a week); empty when
 * no tasks relation is mapped.
 */
export function useDoneTasks(scope: string, taskIds: string[], enabled = true): DayTask[] {
  const mapping = useNotionMapping();
  const inNotion = useJournalHome() === 'notion';
  const dataSourceId = (inNotion && mapping?.daily?.tasksDataSourceId) || null;
  const query = useQuery({
    queryKey: queryKeys.doneTasks(scope, taskIds),
    queryFn: () => withDaily((client) => fetchDoneTasks(client, dataSourceId ?? '', taskIds)),
    enabled: enabled && dataSourceId !== null && taskIds.length > 0,
  });
  return query.data ?? [];
}
