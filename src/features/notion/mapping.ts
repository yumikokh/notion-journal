/**
 * Conversions between Notion pages and the app's journal types, driven by
 * the user's column mapping.
 */

import { isFeeling, type Feeling } from '@/features/journal/feelings';

import { habitsOf, type DailyMapping } from './mapping-config';
import type {
  MonthEntry,
  NotionCover,
  NotionIcon,
  NotionPage,
  NotionProperty,
  NotionRichText,
  PageIcon,
  TodayEntrySnapshot,
} from './types';

/** Notion rejects rich text items longer than this. */
const MAX_TEXT_LENGTH = 2000;

export function extractCoverUrl(cover: NotionCover | null | undefined): string | null {
  if (!cover) return null;
  if (cover.type === 'external') return cover.external.url;
  if (cover.type === 'file') return cover.file.url;
  if (cover.type === 'file_upload') return cover.file_upload.url ?? null;
  return null;
}

function extractIcon(icon: NotionIcon | null | undefined): PageIcon | null {
  if (!icon) return null;
  if (icon.type === 'emoji') return { type: 'emoji', emoji: icon.emoji };
  if (icon.type === 'external') return { type: 'external', url: icon.external.url };
  if (icon.type === 'file') return { type: 'external', url: icon.file.url };
  return null;
}

export function richTextToString(rt: NotionRichText[] | undefined): string {
  return (rt ?? []).map((r) => r.plain_text).join('');
}

/** Read a mapped column; undefined when it isn't mapped or no longer exists. */
function read(
  page: NotionPage,
  name: string | null,
): NotionProperty | undefined {
  return name === null ? undefined : page.properties[name];
}

export function readText(page: NotionPage, name: string | null): string {
  const prop = read(page, name);
  return prop?.type === 'rich_text' ? richTextToString(prop.rich_text) : '';
}

/** Calendar date of a mapped date column (any time part is dropped). */
export function readDate(page: NotionPage, name: string | null): string | null {
  const prop = read(page, name);
  return prop?.type === 'date' ? (prop.date?.start.slice(0, 10) ?? null) : null;
}

/** The page's title, whatever the title column is called. */
export function readTitle(page: NotionPage): string {
  const title = Object.values(page.properties).find((p) => p.type === 'title');
  return title?.type === 'title' ? richTextToString(title.title) : '';
}

function readHabits(page: NotionPage, daily: DailyMapping): Record<string, boolean> {
  const habits: Record<string, boolean> = {};
  for (const { key, name } of habitsOf(daily)) {
    const prop = read(page, name);
    // A column deleted in Notion is left out rather than reported unchecked.
    if (prop?.type === 'checkbox') habits[key] = prop.checkbox;
  }
  return habits;
}

function readTaskIds(page: NotionPage, daily: DailyMapping): string[] {
  const prop = read(page, daily.properties.tasks);
  return prop?.type === 'relation' ? prop.relation.map((r) => r.id) : [];
}

/** Empty snapshot used when no Notion page exists for the date yet. */
export function emptySnapshot(date: string): TodayEntrySnapshot {
  return {
    notionPageId: null,
    date,
    feeling: null,
    feelingColor: null,
    icon: null,
    diary: '',
    habits: {},
    taskIds: [],
    bodyMarkdown: '',
    coverUrl: null,
  };
}

/** Calendar entry for a page that was only just created. */
export function emptyMonthEntry(date: string, pageId: string): MonthEntry {
  return {
    pageId,
    date,
    feeling: null,
    feelingColor: null,
    icon: null,
    habits: {},
    taskIds: [],
    diary: '',
    coverUrl: null,
  };
}

/** Convert a daily page and its body to the app-side snapshot. */
export function pageToSnapshot(
  page: NotionPage,
  bodyMarkdown: string,
  date: string,
  daily: DailyMapping,
): TodayEntrySnapshot {
  const select = read(page, daily.properties.feeling);
  const option = select?.type === 'select' ? select.select : null;
  const feeling = isFeeling(option?.name) ? option.name : null;
  return {
    notionPageId: page.id,
    date,
    feeling,
    feelingColor: feeling ? (option?.color ?? null) : null,
    icon: extractIcon(page.icon),
    diary: readText(page, daily.properties.diary),
    habits: readHabits(page, daily),
    taskIds: readTaskIds(page, daily),
    bodyMarkdown,
    coverUrl: extractCoverUrl(page.cover),
  };
}

/** Convert a daily page to a calendar entry; null when it has no date. */
export function pageToMonthEntry(page: NotionPage, daily: DailyMapping): MonthEntry | null {
  const date = readDate(page, daily.properties.date);
  if (!date) return null;
  const select = read(page, daily.properties.feeling);
  const option = select?.type === 'select' ? select.select : null;
  return {
    pageId: page.id,
    date,
    feeling: option?.name ?? null,
    feelingColor: option?.color ?? null,
    icon: extractIcon(page.icon),
    habits: readHabits(page, daily),
    taskIds: readTaskIds(page, daily),
    diary: readText(page, daily.properties.diary),
    coverUrl: extractCoverUrl(page.cover),
  };
}

// --- Writing ----------------------------------------------------------------

/** The day-level fields the app can change. Absent = leave as it is. */
export type DayPatch = {
  feeling?: Feeling | null;
  diary?: string;
  /** Only the habits that changed, by habit key. */
  habits?: Record<string, boolean>;
};

/** Split text into Notion-sized items without cutting an emoji in half. */
export function chunkText(text: string): string[] {
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > MAX_TEXT_LENGTH) {
    const last = rest.charCodeAt(MAX_TEXT_LENGTH - 1);
    const splitsSurrogatePair = last >= 0xd800 && last <= 0xdbff;
    const end = splitsSurrogatePair ? MAX_TEXT_LENGTH - 1 : MAX_TEXT_LENGTH;
    chunks.push(rest.slice(0, end));
    rest = rest.slice(end);
  }
  if (rest.length > 0) chunks.push(rest);
  return chunks;
}

export function richTextPayload(text: string): { rich_text: { text: { content: string } }[] } {
  return { rich_text: chunkText(text).map((content) => ({ text: { content } })) };
}

/**
 * Property payload for a day patch. Fields without a mapped column are
 * dropped: naming a column that doesn't exist makes Notion refuse the
 * whole update.
 */
export function dayPatchToProperties(
  patch: DayPatch,
  daily: DailyMapping,
): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const { feeling, diary } = daily.properties;
  if (patch.feeling !== undefined && feeling) {
    properties[feeling] = { select: patch.feeling ? { name: patch.feeling } : null };
  }
  if (patch.diary !== undefined && diary) {
    properties[diary] = richTextPayload(patch.diary);
  }
  for (const { key, name } of habitsOf(daily)) {
    const checked = patch.habits?.[key];
    if (checked !== undefined) properties[name] = { checkbox: checked };
  }
  return properties;
}
