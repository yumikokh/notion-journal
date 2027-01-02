/**
 * Color assignments for the Insights dashboard.
 *
 * Reuses the existing Notion select palette (`notionChipColor`) so the charts
 * feel native to the rest of the app rather than introducing ad-hoc brand
 * colors.
 */

import { notionChipColor } from '@/features/notion/colors';
import type { NotionSelectColor } from '@/features/notion/types';

export type Scheme = 'light' | 'dark';

/** Hues handed to habits in display order, so each bar is easy to tell apart. */
const HABIT_COLORS: NotionSelectColor[] = ['blue', 'green', 'purple', 'orange', 'red', 'pink'];

/** Feeling scores 1..5 mapped low→high; used to tint trend points by value. */
const SCORE_COLORS: NotionSelectColor[] = ['red', 'orange', 'yellow', 'blue', 'green'];

export function habitColor(index: number, scheme: Scheme) {
  return notionChipColor(HABIT_COLORS[index % HABIT_COLORS.length], scheme);
}

/** Tint for a (possibly fractional) feeling score, rounded to the nearest band. */
export function scoreColor(score: number, scheme: Scheme) {
  const idx = Math.min(SCORE_COLORS.length - 1, Math.max(0, Math.round(score) - 1));
  return notionChipColor(SCORE_COLORS[idx], scheme);
}

/** Primary accent for the trend line / area fill. */
export function accentColor(scheme: Scheme) {
  return notionChipColor('blue', scheme).text;
}
