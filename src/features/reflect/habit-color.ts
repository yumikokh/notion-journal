import { notionChipColor } from '@/features/notion/colors';
import type { NotionSelectColor } from '@/features/notion/types';

/** Hues handed to habits in display order, so each row is easy to tell apart. */
const HABIT_COLORS: NotionSelectColor[] = ['blue', 'green', 'purple', 'orange', 'red', 'pink'];

export function habitColor(index: number, scheme: 'light' | 'dark') {
  return notionChipColor(HABIT_COLORS[index % HABIT_COLORS.length], scheme);
}
