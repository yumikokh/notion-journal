import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';

import { mergeMonth, monthQueryOptions } from '@/features/journal/use-month-entries';
import type { MonthEntry } from '@/features/notion/types';
import { useOutbox } from '@/features/outbox/instance';

import type { WeekRange } from './week-range';

/**
 * The week's journal entries in date order, read from the same month
 * queries the calendar uses — a week touches at most two months.
 */
export function useWeekEntries(range: WeekRange): {
  entries: MonthEntry[];
  isLoading: boolean;
  /** Also while what is shown is being checked. */
  isFetching: boolean;
} {
  const months = [...new Set([range.start.slice(0, 7), range.end.slice(0, 7)])];
  const { loaded, isLoading, isFetching } = useQueries({
    queries: months.map(monthQueryOptions),
    combine: (results) => ({
      loaded: results.flatMap((result) => result.data ?? []),
      isLoading: results.some((result) => result.isLoading),
      isFetching: results.some((result) => result.isFetching),
    }),
  });
  const { operations } = useOutbox();
  const entries = useMemo(
    () =>
      mergeMonth(loaded, operations)
        .filter((entry) => entry.date >= range.start && entry.date <= range.end)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [loaded, operations, range.start, range.end],
  );
  return { entries, isLoading, isFetching };
}
