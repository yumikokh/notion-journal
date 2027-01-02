import { useColorScheme } from 'react-native';

import { notionChipColor } from '@/features/notion/colors';
import type { MonthEntry, NotionSelectColor } from '@/features/notion/types';
import { useTodayKey } from '@/hooks/use-today-key';

import { FEELING_NOTION_COLORS, isFeeling, type Feeling } from './feelings';
import { useMonthEntries } from './use-month-entries';

/** Colors the user gave the moods in Notion, as seen in loaded entries. */
export function collectFeelingColors(
  entries: MonthEntry[],
): Partial<Record<Feeling, NotionSelectColor>> {
  const colors: Partial<Record<Feeling, NotionSelectColor>> = {};
  for (const { feeling, feelingColor } of entries) {
    if (isFeeling(feeling) && feelingColor) colors[feeling] = feelingColor;
  }
  return colors;
}

/** Chip colors per mood: the user's own from Notion, or the app's defaults. */
export function useFeelingColors(): (feeling: Feeling) => { background: string; text: string } {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const entries = useMonthEntries(useTodayKey().slice(0, 7));
  const learned = collectFeelingColors(entries.data ?? []);
  return (feeling) => notionChipColor(learned[feeling] ?? FEELING_NOTION_COLORS[feeling], scheme);
}
