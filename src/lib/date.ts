/**
 * Date helpers for journal entries.
 *
 * Journals are keyed by local calendar date. The Notion daily page title
 * follows the `@<Month> <Day>, <Year>` format (e.g. `@May 7, 2026`).
 */

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** Local-time `YYYY-MM-DD` key used to identify a journal entry. */
export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Notion daily page title, e.g. `@May 7, 2026`. */
export function formatJournalTitle(date: Date): string {
  return `@${MONTH_NAMES[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/** Returns a new Date shifted by `days`, without mutating the input. */
export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** Parse a `YYYY-MM-DD` key as local midnight. */
export function parseDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** The key of the day after `key`. */
export function nextDateKey(key: string): string {
  return toDateKey(addDays(parseDateKey(key), 1));
}

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

/** `月` for a date key. */
export function weekdayOf(key: string): string {
  return WEEKDAY_LABELS[parseDateKey(key).getDay()];
}

/** Day heading with the year, for days far apart: `2026年11月25日 (水)`. */
export function formatFullDay(date: Date): string {
  return `${date.getFullYear()}年${formatDayHeading(date)}`;
}

/** Day heading, e.g. `11月25日 (水)`. */
export function formatDayHeading(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日 (${WEEKDAY_LABELS[date.getDay()]})`;
}
