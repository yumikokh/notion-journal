/**
 * AI draft of a weekly reflection. The model's lists become plain text in
 * the same four fields the user writes by hand, so a draft is edited and
 * saved exactly like anything else.
 */

import { buildWeekCalendarContext } from '@/features/calendar/calendar-context';
import type { MonthEntry } from '@/features/notion/types';
import type { CalendarEvent, WeeklyDraftEntry } from '@/lib/supabase';

import type { ReflectionDraft } from './use-reflection-draft';
import {
  REFLECTION_FIELD_KEYS,
  type ReflectionFieldKey,
  type ReflectionFields,
  type WeeklyReflection,
} from './weekly-reflection';

export type WeeklyDraft = { fields: ReflectionFields; summary: string };

export type WeekMaterial = {
  entries: MonthEntry[];
  /** Page body (Notion markdown) by date. */
  bodies: Record<string, string>;
  events: CalendarEvent[];
};

export function buildDraftRequest(
  range: { start: string; end: string },
  { entries, bodies, events }: WeekMaterial,
) {
  const days: WeeklyDraftEntry[] = entries.map((entry) => ({
    date: entry.date,
    feeling: entry.feeling,
    habits: Object.keys(entry.habits).filter((key) => entry.habits[key]),
    diary: entry.diary,
    body: bodies[entry.date] ?? '',
  }));
  return {
    weekStart: range.start,
    weekEnd: range.end,
    entries: days,
    calendarContext: buildWeekCalendarContext(events) || undefined,
  };
}

function toLines(value: unknown): string | null {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) return null;
  return value
    .map((item) => item.trim())
    .filter(Boolean)
    .join('\n');
}

/** Read the function's answer; null when it isn't what we asked for. */
export function parseWeeklyDraft(value: unknown): WeeklyDraft | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.summary !== 'string') return null;
  const fields = {} as ReflectionFields;
  for (const key of REFLECTION_FIELD_KEYS) {
    const text = toLines(raw[key]);
    if (text === null) return null;
    fields[key] = text;
  }
  return { fields, summary: raw.summary.trim() };
}

/**
 * Put an AI draft into the editor. With `keepWritten`, fields that already
 * hold text stay as they are. The summary goes to the page body, so it is
 * only offered while that is still empty.
 */
export function applyAiDraft(
  ai: WeeklyDraft,
  current: WeeklyReflection,
  fields: ReflectionFieldKey[],
  keepWritten: boolean,
): ReflectionDraft {
  const next: Partial<ReflectionFields> = {};
  for (const key of fields) {
    next[key] = keepWritten && current[key].trim() !== '' ? current[key] : ai.fields[key];
  }
  return { fields: next, summary: current.bodyMarkdown.trim() === '' ? ai.summary : '' };
}
