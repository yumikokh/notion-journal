/** What a week left behind, as numbers to write a reflection from. */

import { FEELINGS, isFeeling, type Feeling } from '@/features/journal/feelings';
import type { MonthEntry } from '@/features/notion/types';
import { parseBody } from '@/features/today/post';

export type WeekSummary = {
  recordedDays: number;
  posts: number;
  /** Times each mood was recorded, happiest first; unused moods are left out. */
  feelings: { feeling: Feeling; count: number }[];
};

/**
 * Count posts and moods. A day's own mood counts only when none of its posts
 * carry one — otherwise it is just the last of those moods again.
 */
export function summarizeWeek(
  entries: MonthEntry[],
  bodies: Record<string, string>,
): WeekSummary {
  const counts = new Map<Feeling, number>();
  let postCount = 0;
  for (const entry of entries) {
    const { posts } = parseBody(bodies[entry.date] ?? '');
    postCount += posts.length;
    const moods = posts.map((post) => post.feeling).filter((f) => f !== null);
    if (moods.length === 0 && isFeeling(entry.feeling)) moods.push(entry.feeling);
    for (const mood of moods) counts.set(mood, (counts.get(mood) ?? 0) + 1);
  }
  return {
    recordedDays: entries.length,
    posts: postCount,
    feelings: FEELINGS.filter((f) => counts.has(f)).map((feeling) => ({
      feeling,
      count: counts.get(feeling) ?? 0,
    })),
  };
}
