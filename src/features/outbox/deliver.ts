/** Sends one outbox operation to Notion and reflects it in the read cache. */

import type { QueryClient } from '@tanstack/react-query';

import { FEELING_NOTION_COLORS } from '@/features/journal/feelings';
import { NotionApiError, NotionNetworkError } from '@/features/notion/client';
import { appendPost, updateDay } from '@/features/notion/journal-api';
import { emptyMonthEntry, emptySnapshot, type DayPatch } from '@/features/notion/mapping';
import { saveWeeklyReflection } from '@/features/notion/reflection-api';
import { NotionNotReadyError, withDaily, withReflection } from '@/features/notion/session';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import {
  emptyWeeklyReflection,
  type ReflectionFields,
  type WeeklyReflection,
} from '@/features/reflect/weekly-reflection';
import { appendPostToBody } from '@/features/today/post';
import { queryKeys } from '@/lib/query-keys';

import type { FailureKind, Operation } from './outbox';

export function classifyFailure(error: unknown): FailureKind {
  if (error instanceof NotionNetworkError) return 'offline';
  // Reflections are optional, so lacking one must not hold up the journal.
  if (error instanceof NotionNotReadyError) {
    return error.missing === 'reflection' ? 'rejected' : 'auth';
  }
  if (error instanceof NotionApiError) {
    if (error.status === 401) return 'auth';
    // Rate limits, conflicts and outages pass; anything else is about the request.
    if (error.status === 429 || error.status === 409 || error.status >= 500) return 'offline';
  }
  return 'rejected';
}

/** Apply a day patch to a snapshot — same result Notion will report back. */
export function applyDayPatch<T extends TodayEntrySnapshot | MonthEntry>(
  entry: T,
  patch: DayPatch,
): T {
  const next = { ...entry };
  if (patch.feeling !== undefined) {
    next.feeling = patch.feeling;
    next.feelingColor =
      patch.feeling === entry.feeling
        ? entry.feelingColor
        : patch.feeling && FEELING_NOTION_COLORS[patch.feeling];
  }
  if (patch.diary !== undefined) next.diary = patch.diary;
  if (patch.habits) next.habits = { ...entry.habits, ...patch.habits };
  return next;
}

/** Apply a reflection save — same result Notion will report back. */
export function mergeReflection(
  reflection: WeeklyReflection,
  save: { fields: Partial<ReflectionFields>; summary: string; notionPageId?: string },
): WeeklyReflection {
  return {
    ...reflection,
    ...save.fields,
    notionPageId: save.notionPageId ?? reflection.notionPageId,
    bodyMarkdown: reflection.bodyMarkdown.trim() === '' ? save.summary : reflection.bodyMarkdown,
  };
}

/**
 * Update the cached day in place. A refetch started before the write would
 * bring back the old state, so it is dropped first; with nothing cached
 * there is nothing to patch and the day is simply loaded fresh.
 */
async function patchCachedDay(
  queryClient: QueryClient,
  date: string,
  pageId: string,
  update: (snapshot: TodayEntrySnapshot) => TodayEntrySnapshot,
): Promise<void> {
  const queryKey = queryKeys.day(date);
  const cached = queryClient.getQueryData<TodayEntrySnapshot>(queryKey);
  if (!cached) {
    await queryClient.invalidateQueries({ queryKey });
    return;
  }
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<TodayEntrySnapshot>(queryKey, (current) =>
    update({ ...(current ?? emptySnapshot(date)), notionPageId: pageId }),
  );
}

/** Update the calendar's copy of the day, adding it when it is new. */
async function patchCachedMonth(
  queryClient: QueryClient,
  date: string,
  pageId: string,
  patch: DayPatch,
): Promise<void> {
  const queryKey = queryKeys.month(date.slice(0, 7));
  if (!queryClient.getQueryData<MonthEntry[]>(queryKey)) return;
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<MonthEntry[]>(queryKey, (entries) => {
    if (!entries) return entries;
    if (entries.some((e) => e.date === date)) {
      return entries.map((e) => (e.date === date ? applyDayPatch(e, patch) : e));
    }
    return [...entries, applyDayPatch(emptyMonthEntry(date, pageId), patch)];
  });
}

export async function deliverOperation(
  queryClient: QueryClient,
  operation: Operation,
): Promise<void> {
  switch (operation.kind) {
    case 'post': {
      const { date, post } = operation;
      const pageId = await withDaily((client, daily) =>
        appendPost(client, daily, date, post, { checkExisting: operation.attempts > 1 }),
      );
      await patchCachedDay(queryClient, date, pageId, (day) => ({
        ...day,
        bodyMarkdown: appendPostToBody(day.bodyMarkdown, post),
      }));
      await patchCachedMonth(queryClient, date, pageId, {});
      return;
    }
    case 'day': {
      const { date, patch } = operation;
      const pageId = await withDaily((client, daily) => updateDay(client, daily, date, patch));
      await patchCachedDay(queryClient, date, pageId, (day) => applyDayPatch(day, patch));
      await patchCachedMonth(queryClient, date, pageId, patch);
      return;
    }
    case 'reflection': {
      const { weekStart, weekEnd, fields, summary } = operation;
      const range = { start: weekStart, end: weekEnd };
      const pageId = await withReflection((client, reflection) =>
        saveWeeklyReflection(client, reflection, range, fields, summary),
      );
      const queryKey = queryKeys.reflection(weekStart);
      const cached = queryClient.getQueryData<WeeklyReflection>(queryKey);
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<WeeklyReflection>(
        queryKey,
        mergeReflection(cached ?? emptyWeeklyReflection(weekStart, weekEnd), {
          fields,
          summary,
          notionPageId: pageId,
        }),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.reflectionDates });
      return;
    }
  }
}
