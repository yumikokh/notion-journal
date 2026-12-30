import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchEntries } from '@/features/notion/journal-api';
import { withDaily } from '@/features/notion/session';
import type { MonthEntry } from '@/features/notion/types';
import { applyDayPatch } from '@/features/outbox/deliver';
import { useOutbox } from '@/features/outbox/instance';
import type { Operation } from '@/features/outbox/outbox';
import { queryKeys } from '@/lib/query-keys';

/** Query for one month of entries (`YYYY-MM`), shared by every reader. */
export function monthQueryOptions(yearMonth: string) {
  return {
    queryKey: queryKeys.month(yearMonth),
    queryFn: (): Promise<MonthEntry[]> =>
      withDaily((client, daily) => {
        const [year, month] = yearMonth.split('-').map(Number);
        const lastDay = new Date(year, month, 0).getDate();
        return fetchEntries(client, daily, `${yearMonth}-01`, `${yearMonth}-${lastDay}`);
      }),
    // Months mount and unmount constantly while the calendar scrolls;
    // without a staleTime every remount would query Notion again.
    staleTime: 5 * 60 * 1000,
  };
}

/** Show unsent moods, habits and diary text on days that already have an entry. */
export function mergeMonth(entries: MonthEntry[], operations: Operation[]): MonthEntry[] {
  const patches = operations.filter((op) => op.kind === 'day');
  if (patches.length === 0) return entries;
  return entries.map((entry) =>
    patches
      .filter((op) => op.date === entry.date)
      .reduce((merged, op) => applyDayPatch(merged, op.patch), entry),
  );
}

/** One month of entries for the calendar and the journal list. */
export function useMonthEntries(yearMonth: string) {
  const query = useQuery(monthQueryOptions(yearMonth));
  const { operations } = useOutbox();
  const data = useMemo(
    () => (query.data ? mergeMonth(query.data, operations) : undefined),
    [query.data, operations],
  );
  return { ...query, data };
}
