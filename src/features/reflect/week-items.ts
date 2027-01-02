/** What was written in a week, one thing at a time and in the user's own words. */

import { isFeeling, type Feeling } from '@/features/journal/feelings';
import type { MonthEntry } from '@/features/notion/types';
import { plainText } from '@/features/search/plain-text';
import { parseBody } from '@/features/today/post';

export type WeekItem = { date: string; feeling: Feeling | null; text: string };

/** Written with one of these, words are shown as they are and never given to an AI. */
const HARD_FEELINGS: readonly Feeling[] = ['(TT)', '(`A´)'];

export function isHard({ feeling }: { feeling: Feeling | null }): boolean {
  return feeling !== null && HARD_FEELINGS.includes(feeling);
}

/** The mood of a day: its own, or else the last one among its posts. */
export function dayFeeling(entry: MonthEntry, body = ''): Feeling | null {
  if (isFeeling(entry.feeling)) return entry.feeling;
  return parseBody(body).posts.findLast((post) => post.feeling !== null)?.feeling ?? null;
}

function dayItems(entry: MonthEntry, body: string): WeekItem[] {
  const { posts, rest } = parseBody(body);
  // The day's mood is the last of its posts' moods, unless they have none.
  const shared = posts.some((post) => post.feeling !== null) ? null : dayFeeling(entry);
  const written = [
    ...posts.map((post) => ({ feeling: post.feeling ?? shared, text: post.text.trim() })),
    { feeling: shared, text: plainText(rest).trim() },
  ].filter(({ text }) => text !== '');
  // The diary sums up the rest, so it only counts where there is no rest.
  const items = written.length > 0 ? written : [{ feeling: shared, text: entry.diary.trim() }];
  return items.filter(({ text }) => text !== '').map((item) => ({ date: entry.date, ...item }));
}

/** In the order they were written. */
export function weekItems(entries: MonthEntry[], bodies: Record<string, string>): WeekItem[] {
  return entries.flatMap((entry) => dayItems(entry, bodies[entry.date] ?? ''));
}
