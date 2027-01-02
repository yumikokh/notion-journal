/** Sends one outbox operation to the journal and reflects it in the read cache. */

import type { QueryClient } from '@tanstack/react-query';

import { FEELING_NOTION_COLORS } from '@/features/journal/feelings';
import { NotionApiError, NotionNetworkError } from '@/features/notion/client';
import { emptyMonthEntry, emptySnapshot, type DayPatch } from '@/features/notion/mapping';
import { NotionNotReadyError } from '@/features/notion/session';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import {
  emptyWeeklyReflection,
  type ReflectionFields,
  type WeeklyReflection,
} from '@/features/reflect/weekly-reflection';
import { monthBounds } from '@/features/journal/month-bounds';
import { currentStore } from '@/features/storage/current-store';
import { loadJournalHome } from '@/features/storage/home';
import type { JournalStore } from '@/features/storage/journal-store';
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

/**
 * Reading back from the device costs nothing and is exact, so after a write
 * there the cache is replaced with what is stored instead of patched.
 */
export async function reloadStoredDay(
  queryClient: QueryClient,
  store: JournalStore,
  date: string,
): Promise<void> {
  const yearMonth = date.slice(0, 7);
  const { start, end } = monthBounds(yearMonth);
  const [day, month] = await Promise.all([store.readDay(date), store.readEntries(start, end)]);
  await queryClient.cancelQueries({ queryKey: queryKeys.day(date) });
  await queryClient.cancelQueries({ queryKey: queryKeys.month(yearMonth) });
  queryClient.setQueryData(queryKeys.day(date), day);
  queryClient.setQueryData(queryKeys.month(yearMonth), month);
  void queryClient.invalidateQueries({ queryKey: queryKeys.range });
  void queryClient.invalidateQueries({ queryKey: queryKeys.allBodies });
  void queryClient.invalidateQueries({ queryKey: queryKeys.search });
}

async function deliverToDevice(queryClient: QueryClient, operation: Operation): Promise<void> {
  const store = await currentStore();
  if (operation.kind === 'reflection') {
    const { weekStart, weekEnd, fields, summary } = operation;
    const range = { start: weekStart, end: weekEnd };
    await store.saveReflection(range, fields, summary);
    const queryKey = queryKeys.reflection(weekStart);
    const saved = await store.readReflection(range);
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData(queryKey, saved);
    void queryClient.invalidateQueries({ queryKey: queryKeys.reflectionDates });
    return;
  }
  if (operation.kind === 'post') {
    const isRetry = operation.attempts > 1;
    await store.appendPost(operation.date, operation.post, { id: operation.id, isRetry });
  } else {
    await store.updateDay(operation.date, operation.patch);
  }
  await reloadStoredDay(queryClient, store, operation.date);
}

export async function deliverOperation(
  queryClient: QueryClient,
  operation: Operation,
): Promise<void> {
  const onDevice = (await loadJournalHome()) === 'device';
  await (onDevice ? deliverToDevice : deliverToNotion)(queryClient, operation);
  void queryClient.invalidateQueries({ queryKey: queryKeys.search });
}

async function deliverToNotion(queryClient: QueryClient, operation: Operation): Promise<void> {
  const store = await currentStore();
  switch (operation.kind) {
    case 'post': {
      const { date, post } = operation;
      const pageId = await store.appendPost(date, post, {
        id: operation.id,
        isRetry: operation.attempts > 1,
      });
      await patchCachedDay(queryClient, date, pageId, (day) => ({
        ...day,
        bodyMarkdown: appendPostToBody(day.bodyMarkdown, post),
      }));
      await patchCachedMonth(queryClient, date, pageId, {});
      return;
    }
    case 'day': {
      const { date, patch } = operation;
      const pageId = await store.updateDay(date, patch);
      await patchCachedDay(queryClient, date, pageId, (day) => applyDayPatch(day, patch));
      await patchCachedMonth(queryClient, date, pageId, patch);
      return;
    }
    case 'reflection': {
      const { weekStart, weekEnd, fields, summary } = operation;
      const range = { start: weekStart, end: weekEnd };
      const pageId = await store.saveReflection(range, fields, summary);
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
