/**
 * The one door to the journal, whichever home it has. Screens and the
 * outbox read and write through this and don't know which one is behind it.
 */

import type { Feeling } from '@/features/journal/feelings';
import type { DayPatch } from '@/features/notion/mapping';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import type { WeekRange } from '@/features/reflect/week-range';
import type { ReflectionFields, WeeklyReflection } from '@/features/reflect/weekly-reflection';
import type { Post } from '@/features/today/post';

export type PhotoFile = { bytes: Uint8Array; filename: string; mimeType: string };

/** Everything written on one day, or in one week's reflection, to search in. */
export type JournalText = {
  kind: 'day' | 'week';
  /** The day, or the Monday of the week. */
  date: string;
  feeling: Feeling | null;
  text: string;
};
export type JournalTexts = {
  texts: JournalText[];
  /** Everything ever written is among them. If not, `findTexts` can find more. */
  complete: boolean;
  /** The latest day whose text hasn't been read; null = none, or not known yet. */
  unreadUpTo: string | null;
};
export type ReadProgress = { done: number; total: number };
/** Where a search goes on, for whoever it came from. */
export type FindCursor = (string | null)[];

export type JournalStore = {
  /** A day with its text; an empty snapshot when nothing was written. */
  readDay(date: string): Promise<TodayEntrySnapshot>;
  /** Every entry between two dates (inclusive), in date order. */
  readEntries(start: string, end: string): Promise<MonthEntry[]>;
  readEarliestDate(): Promise<string | null>;
  /** Day texts as markdown, by date. */
  readBodies(entries: Pick<MonthEntry, 'date' | 'pageId'>[]): Promise<Record<string, string>>;

  // Writes return the id of the entry they went to.
  /** `id` identifies the post across retries; `isRetry` = it may have arrived already. */
  appendPost(
    date: string,
    post: Post,
    options: { id: string; isRetry: boolean },
  ): Promise<string>;
  updateDay(date: string, patch: DayPatch): Promise<string>;
  setCover(date: string, photo: PhotoFile): Promise<string>;
  removeCover(entry: { date: string; pageId: string }): Promise<void>;

  readReflection(range: WeekRange): Promise<WeeklyReflection | null>;
  /** One date inside every week that has a reflection. */
  readReflectionDates(): Promise<string[]>;
  saveReflection(
    range: WeekRange,
    fields: Partial<ReflectionFields>,
    summary: string,
  ): Promise<string>;

  /** The texts that can be searched right now, without asking anybody. */
  readTexts(): Promise<JournalTexts>;
  /**
   * Bring those up to date and go further back, reading no more than `days`
   * of them. What was read before an error is kept.
   */
  refreshTexts(options: {
    days: number;
    onProgress?: (progress: ReadProgress) => void;
  }): Promise<void>;
  /**
   * Look for words where not everything has been read. What is found is among
   * the texts afterwards; the newest come first. Null = that was all.
   */
  findTexts(words: string[], cursor: FindCursor | null): Promise<FindCursor | null>;
};
