/**
 * The five moods Nikki records, best → worst, as they are written down: the
 * option name in the user's Notion select column (Notion creates a missing
 * option on first write) and the mark in front of a post. Days that are
 * already recorded depend on these; the app itself shows `FEELING_EMOJI`.
 */

import type { NotionSelectColor } from '@/features/notion/types';

export const FEELINGS = ['(^^)', '(˙-˙)', '(- -)', '(TT)', '(`A´)'] as const;
export type Feeling = (typeof FEELINGS)[number];

/**
 * Notion select color for each feeling: used when creating the column from
 * the template, and as the fallback tint for a feeling whose real color
 * hasn't been seen in the loaded entries yet.
 */
export const FEELING_NOTION_COLORS: Record<Feeling, NotionSelectColor> = {
  '(^^)': 'pink',
  '(˙-˙)': 'yellow',
  '(- -)': 'gray',
  '(TT)': 'blue',
  '(`A´)': 'brown',
};

/** What the app shows. Picked to stay apart at the size of a calendar cell. */
export const FEELING_EMOJI: Record<Feeling, string> = {
  '(^^)': '😊',
  '(˙-˙)': '😐',
  '(- -)': '😮‍💨',
  '(TT)': '😢',
  '(`A´)': '😡',
};

/** Spoken labels, and what the moods are called in words. */
export const FEELING_LABELS: Record<Feeling, string> = {
  '(^^)': 'うれしい',
  '(˙-˙)': 'ふつう',
  '(- -)': 'つかれた',
  '(TT)': 'かなしい',
  '(`A´)': 'いらいら',
};

export function isFeeling(value: unknown): value is Feeling {
  return typeof value === 'string' && (FEELINGS as readonly string[]).includes(value);
}
