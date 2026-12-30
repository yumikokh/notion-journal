import { useQuery } from '@tanstack/react-query';

import { fetchEarliestDate } from '@/features/notion/journal-api';
import { withDaily } from '@/features/notion/session';
import { queryKeys } from '@/lib/query-keys';

/**
 * The earliest entry date — the real lower bound for the week and month
 * pickers. It only moves when history is backfilled, so it is cached long;
 * callers fall back to a fixed window while it loads.
 */
export function useJournalRange() {
  return useQuery<string | null>({
    queryKey: queryKeys.range,
    queryFn: () => withDaily(fetchEarliestDate),
    staleTime: 24 * 60 * 60 * 1000,
  });
}
