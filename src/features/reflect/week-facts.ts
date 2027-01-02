/** What can be counted or looked up about a week, without any AI. */

import { FEELINGS, type Feeling } from '@/features/journal/feelings';
import type { HabitDef } from '@/features/notion/mapping-config';
import type { MonthEntry } from '@/features/notion/types';
import { parseBody } from '@/features/today/post';
import { addDays, parseDateKey, toDateKey } from '@/lib/date';

import { dayFeeling, isHard, type WeekItem } from './week-items';
import type { WeekRange } from './week-range';

export type WeekDay = {
  date: string;
  feeling: Feeling | null;
  /** Still to come, so nothing about it can have been missed. */
  ahead: boolean;
};

export type WeekHabit = HabitDef & {
  /** Monday to Sunday. */
  done: boolean[];
  count: number;
  /** The same for the week before; null when nothing was recorded then. */
  before: number | null;
};

export type WeekPhoto = { date: string; url: string; caption: string };

export type WeekFacts = {
  days: WeekDay[];
  habits: WeekHabit[];
  photos: WeekPhoto[];
  recordedDays: number;
  posts: number;
};

const SENTENCE = /^[^。！？!?\n]+[。！？!?]?/;

/** The first words of that day, from its happiest moment if it has several. */
function captionOf(date: string, items: WeekItem[]): string {
  const rank = ({ feeling }: WeekItem) => (feeling ? FEELINGS.indexOf(feeling) : 1);
  const [best] = items
    .filter((item) => item.date === date && !isHard(item))
    .sort((a, b) => rank(a) - rank(b));
  return best?.text.match(SENTENCE)?.[0] ?? '';
}

export function buildWeekFacts(
  range: WeekRange,
  week: {
    entries: MonthEntry[];
    bodies: Record<string, string>;
    items: WeekItem[];
    habits: HabitDef[];
    previous: MonthEntry[];
  },
  today: string,
): WeekFacts {
  const { entries, bodies, items, habits, previous } = week;
  const byDate = new Map(entries.map((entry) => [entry.date, entry]));
  const dates = Array.from({ length: 7 }, (_, i) =>
    toDateKey(addDays(parseDateKey(range.start), i)),
  );
  return {
    days: dates.map((date) => {
      const entry = byDate.get(date);
      const feeling = entry ? dayFeeling(entry, bodies[date]) : null;
      return { date, feeling, ahead: date > today };
    }),
    habits: habits.map(({ key, name }) => {
      const done = dates.map((date) => byDate.get(date)?.habits[key] ?? false);
      return {
        key,
        name,
        done,
        count: done.filter(Boolean).length,
        before: previous.length > 0 ? previous.filter((entry) => entry.habits[key]).length : null,
      };
    }),
    photos: entries.flatMap(({ date, coverUrl }) =>
      coverUrl ? [{ date, url: coverUrl, caption: captionOf(date, items) }] : [],
    ),
    recordedDays: entries.length,
    posts: entries.reduce(
      (sum, { date }) => sum + parseBody(bodies[date] ?? '').posts.length,
      0,
    ),
  };
}
