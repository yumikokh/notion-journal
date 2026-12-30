/**
 * The five moods Nikki records, best → worst. Each is both the label shown
 * in the app and the option name written to the user's Notion select column
 * (Notion creates a missing option on first write).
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

/** Spoken labels — VoiceOver can't make sense of kaomoji. */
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
