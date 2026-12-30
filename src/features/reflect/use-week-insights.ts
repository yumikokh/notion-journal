import { useMemo } from 'react';

import {
  buildDailyTrend,
  buildHabitRates,
  type HabitRate,
  type TrendPoint,
} from '@/features/insights/insights';
import { useHabits } from '@/features/notion/use-notion-connection';
import { parseDateKey, toDateKey } from '@/lib/date';

import { useWeekEntries } from './use-week-entries';
import { weekElapsedDays, type WeekRange } from './week-range';

export type WeekInsightsData = {
  /** One point per day, Monday → Sunday; unrecorded days are null. */
  trend: TrendPoint[];
  /** Achievement per habit over the elapsed part of the week. */
  habitRates: HabitRate[];
  /** Elapsed-days denominator (7 for past weeks, 1..7 for the current one). */
  elapsedDays: number;
  /** Distinct recorded days inside the week (drives the empty state). */
  recordedDays: number;
};

/** The week's chart data, derived from its journal entries. */
export function useWeekInsights(
  range: WeekRange,
  today: Date,
): { data: WeekInsightsData; isLoading: boolean } {
  const { entries, isLoading } = useWeekEntries(range);
  const habits = useHabits();
  const { start, end } = range;
  const todayKey = toDateKey(today);

  const data = useMemo<WeekInsightsData>(() => {
    const elapsedDays = weekElapsedDays({ start, end }, parseDateKey(todayKey));
    return {
      trend: buildDailyTrend(entries, start, end),
      habitRates: buildHabitRates(entries, habits, elapsedDays),
      elapsedDays,
      recordedDays: entries.length,
    };
  }, [entries, habits, start, end, todayKey]);

  return { data, isLoading };
}
