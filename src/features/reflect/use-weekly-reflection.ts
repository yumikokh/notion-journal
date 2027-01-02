import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { mergeReflection } from '@/features/outbox/deliver';
import { useOutbox } from '@/features/outbox/instance';
import type { Operation, ReflectionOperation } from '@/features/outbox/outbox';
import { currentStore } from '@/features/storage/current-store';
import { queryKeys } from '@/lib/query-keys';

import type { WeekRange } from './week-range';
import { emptyWeeklyReflection, type WeeklyReflection } from './weekly-reflection';

/** Lay unsent saves for the week over what Notion last told us. */
export function mergePendingReflection(
  server: WeeklyReflection,
  operations: Operation[],
): { reflection: WeeklyReflection; pending: ReflectionOperation | null } {
  const waiting = operations.filter(
    (op): op is ReflectionOperation =>
      op.kind === 'reflection' && op.weekStart === server.weekStart,
  );
  return {
    reflection: waiting.reduce(mergeReflection, server),
    pending: waiting.at(-1) ?? null,
  };
}

/**
 * The week's reflection, including a save that hasn't reached Notion yet.
 * `enabled` is whether the journal has a place for them at all.
 */
export function useWeeklyReflection(range: WeekRange, enabled: boolean) {
  const query = useQuery({
    queryKey: queryKeys.reflection(range.start),
    enabled,
    queryFn: async () =>
      (await (await currentStore()).readReflection(range)) ??
      emptyWeeklyReflection(range.start, range.end),
  });
  const { operations } = useOutbox();
  const merged = useMemo(
    () =>
      mergePendingReflection(
        query.data ?? emptyWeeklyReflection(range.start, range.end),
        operations,
      ),
    [query.data, operations, range.start, range.end],
  );
  return { ...merged, query };
}
