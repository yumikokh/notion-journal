import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useDoneTasks } from '@/features/journal/use-day';
import { currentStore } from '@/features/storage/current-store';
import { useHabits } from '@/features/storage/use-journal-home';
import { queryKeys } from '@/lib/query-keys';

import { useWeekEntries } from './use-week-entries';
import { buildWeekFacts } from './week-facts';
import { weekItems } from './week-items';
import { shiftWeek, type WeekRange } from './week-range';

const NO_BODIES: Record<string, string> = {};

/**
 * Everything that was written in a week, and what can be counted about it.
 * Reading the page bodies costs a request per day, so it only happens while
 * `enabled` (the visible page).
 */
export function useWeek(range: WeekRange, today: string, enabled: boolean) {
  const { entries, isLoading, isFetching } = useWeekEntries(range);
  const { entries: previous } = useWeekEntries(shiftWeek(range, -1));
  const habits = useHabits();
  const query = useQuery({
    queryKey: queryKeys.bodies(
      range.start,
      entries.map(({ pageId }) => pageId),
    ),
    queryFn: async () => (await currentStore()).readBodies(entries),
    enabled: enabled && entries.length > 0,
  });
  const bodies = query.data ?? NO_BODIES;
  const taskIds = entries.flatMap((entry) => entry.taskIds);
  const { start, end } = range;

  return {
    ...useMemo(() => {
      const items = weekItems(entries, bodies);
      const week = { entries, bodies, items, habits, previous };
      return { items, facts: buildWeekFacts({ start, end }, week, today) };
    }, [start, end, entries, bodies, habits, previous, today]),
    doneTasks: useDoneTasks(start, taskIds, enabled).length,
    isLoading: isLoading || query.isLoading,
    /** Nothing newer is on its way, so it is worth giving to an AI. */
    isSettled: !isFetching && query.isSuccess && !query.isFetching,
  };
}
