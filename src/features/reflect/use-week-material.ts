import { useQuery } from '@tanstack/react-query';

import { useRangeEvents } from '@/features/calendar/use-day-events';
import { useDoneTasks } from '@/features/journal/use-day';
import { fetchBodies } from '@/features/notion/journal-api';
import { withDaily } from '@/features/notion/session';
import { useNotionMapping } from '@/features/notion/use-notion-connection';
import { queryKeys } from '@/lib/query-keys';

import { useWeekEntries } from './use-week-entries';
import { summarizeWeek } from './week-material';
import type { WeekRange } from './week-range';

/**
 * Everything the week offers to write from. Reading the page bodies costs a
 * request per day, so it only happens while `enabled` (the visible page).
 */
export function useWeekMaterial(range: WeekRange, enabled: boolean) {
  const { entries, isLoading } = useWeekEntries(range);
  const pageIds = entries.map((entry) => entry.pageId);
  const bodies = useQuery({
    queryKey: queryKeys.bodies(range.start, pageIds),
    queryFn: () => withDaily((client) => fetchBodies(client, entries)),
    enabled: enabled && entries.length > 0,
  });
  const taskIds = entries.flatMap((entry) => entry.taskIds);
  const tasks = useDoneTasks(range.start, taskIds, enabled);
  const events = useRangeEvents(range.start, range.end, enabled);
  const hasTasks = useNotionMapping()?.daily?.tasksDataSourceId != null;

  return {
    entries,
    bodies: bodies.data ?? {},
    events: events.data ?? [],
    summary: summarizeWeek(entries, bodies.data ?? {}),
    /** null = the user has no such source, so it isn't shown at all. */
    doneTasks: hasTasks ? tasks.length : null,
    eventCount: events.connected ? (events.data?.length ?? 0) : null,
    isLoading: isLoading || bodies.isLoading,
  };
}
