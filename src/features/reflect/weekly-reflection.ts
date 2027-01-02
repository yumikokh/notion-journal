/**
 * A weekly reflection stored in the user's Notion reflection database.
 *
 * Four short fields the user writes (よかったこと / よくなかったこと /
 * トライできること / 次の具体目標), plus the page body as an optional
 * summary. It doesn't matter who filled them in — the user here, an AI
 * draft, or an assistant writing to Notion directly — the app reads and
 * shows the same columns.
 */

import { readDate, readText, richTextPayload } from '@/features/notion/mapping';
import type { ReflectionMapping } from '@/features/notion/mapping-config';
import type { NotionPage } from '@/features/notion/types';

export const REFLECTION_FIELD_KEYS = ['good', 'problem', 'tryNext', 'nextGoal'] as const;
export type ReflectionFieldKey = (typeof REFLECTION_FIELD_KEYS)[number];
export type ReflectionFields = Record<ReflectionFieldKey, string>;

export const REFLECTION_FIELD_LABELS: Record<ReflectionFieldKey, string> = {
  good: 'よかったこと',
  problem: 'よくなかったこと',
  tryNext: 'トライできること',
  nextGoal: '次の具体目標',
};

export const EMPTY_FIELDS: ReflectionFields = { good: '', problem: '', tryNext: '', nextGoal: '' };

export type WeeklyReflection = ReflectionFields & {
  /** null when no page exists for the week yet. */
  notionPageId: string | null;
  /** Monday of the week, YYYY-MM-DD. */
  weekStart: string;
  /** Sunday of the week, YYYY-MM-DD (inclusive). */
  weekEnd: string;
  /** Page body; the app shows it but only writes it onto an empty page. */
  bodyMarkdown: string;
};

export function emptyWeeklyReflection(weekStart: string, weekEnd: string): WeeklyReflection {
  return { notionPageId: null, weekStart, weekEnd, ...EMPTY_FIELDS, bodyMarkdown: '' };
}

/** The four fields that actually have a column in the user's database. */
export function mappedFields(reflection: ReflectionMapping): ReflectionFieldKey[] {
  return REFLECTION_FIELD_KEYS.filter((key) => reflection.properties[key] !== null);
}

export function pageToWeeklyReflection(
  page: NotionPage,
  bodyMarkdown: string,
  weekStart: string,
  weekEnd: string,
  reflection: ReflectionMapping,
): WeeklyReflection {
  const names = reflection.properties;
  return {
    notionPageId: page.id,
    weekStart,
    weekEnd,
    good: readText(page, names.good),
    problem: readText(page, names.problem),
    tryNext: readText(page, names.tryNext),
    nextGoal: readText(page, names.nextGoal),
    bodyMarkdown,
  };
}

/** Property payload for the given fields; ones without a column are skipped. */
export function fieldsToProperties(
  fields: Partial<ReflectionFields>,
  reflection: ReflectionMapping,
): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const key of REFLECTION_FIELD_KEYS) {
    const name = reflection.properties[key];
    const value = fields[key];
    if (name && value !== undefined) properties[name] = richTextPayload(value);
  }
  return properties;
}

export function hasAnyField(fields: ReflectionFields): boolean {
  return REFLECTION_FIELD_KEYS.some((key) => fields[key].trim() !== '');
}

/**
 * Whether the week has something to show. The body counts too: a page can
 * hold a written-up reflection with the four fields still blank.
 */
export function hasSavedReflection(r: WeeklyReflection): boolean {
  return r.notionPageId !== null && (hasAnyField(r) || r.bodyMarkdown.trim() !== '');
}

/** Date of a reflection page, whatever its columns are called. */
export function reflectionDate(page: NotionPage, reflection: ReflectionMapping): string | null {
  return readDate(page, reflection.properties.date);
}

const SUMMARY_HEADING = /^#{1,6}\s*サマリー\s*$/;
const ANY_HEADING = /^#{1,6}\s/;

/**
 * Split a page body into its summary and everything else. The app writes
 * summaries under a サマリー heading; a body without any headings is taken
 * to be a summary as a whole.
 */
export function splitBody(markdown: string): { summary: string; rest: string } {
  const lines = markdown.trim().split('\n');
  const start = lines.findIndex((line) => SUMMARY_HEADING.test(line));
  if (start < 0) {
    const plain = !lines.some((line) => ANY_HEADING.test(line));
    return plain
      ? { summary: markdown.trim(), rest: '' }
      : { summary: '', rest: markdown.trim() };
  }
  const length = lines.slice(start + 1).findIndex((line) => ANY_HEADING.test(line));
  const end = length < 0 ? lines.length : start + 1 + length;
  return {
    summary: lines.slice(start + 1, end).join('\n').trim(),
    rest: [...lines.slice(0, start), ...lines.slice(end)].join('\n').trim(),
  };
}
