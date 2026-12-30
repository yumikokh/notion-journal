import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchReflectionDates } from '@/features/notion/reflection-api';
import { withReflection } from '@/features/notion/session';
import { useOutbox } from '@/features/outbox/instance';
import { queryKeys } from '@/lib/query-keys';

import { weekStartOf } from './week-range';

/**
 * Monday keys of every week that has a reflection; undefined until known.
 * Pages are keyed by whatever date they carry (the app writes the Sunday,
 * people pick any day), so each is mapped to the week it falls in.
 */
export function useReflectedWeeks(): Set<string> | undefined {
  const query = useQuery({
    queryKey: queryKeys.reflectionDates,
    queryFn: () => withReflection(fetchReflectionDates),
    staleTime: 5 * 60 * 1000,
  });
  const { operations } = useOutbox();
  return useMemo(() => {
    if (!query.data) return undefined;
    const weeks = new Set(query.data.map(weekStartOf));
    for (const op of operations) if (op.kind === 'reflection') weeks.add(op.weekStart);
    return weeks;
  }, [query.data, operations]);
}
