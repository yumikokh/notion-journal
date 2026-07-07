/**
 * Pure helpers for the Notion settings UI (connection card + DB/property
 * mapping editor). Kept separate from the React components so the
 * schema-filtering / label-building logic can be unit tested without
 * touching React Native.
 */

import { HABITS, type HabitKey } from '@/features/journal/draft';

import type { DailyMapping, DataSourceProperty, ReflectionMapping } from './mapping-config';
import type { NotionOAuthStatus } from '@/lib/supabase';

// --- Connection card --------------------------------------------------------

/** Japanese label for how the user's Notion workspace is connected. */
export function authTypeLabel(authType: NonNullable<Extract<NotionOAuthStatus, { connected: true }>['authType']>): string {
  switch (authType) {
    case 'oauth':
      return 'OAuth';
    case 'internal':
      return 'トークン';
    case 'env':
      return '開発環境の共有トークン';
  }
}

// --- Property type filtering -------------------------------------------------

/** Notion property types this app ever reads/writes for mapping purposes. */
export type MappedPropertyType = 'date' | 'select' | 'rich_text' | 'checkbox' | 'title';

/** One selectable option in a property-picker modal. `name: null` = "割り当てない" (habits only). */
export type PropertyOption = { name: string | null; label: string };

export const UNASSIGN_LABEL = '割り当てない';

/**
 * Options for a property-picker modal: every schema property of the
 * required type, optionally prefixed with an "unassign" choice (used for
 * optional habit checkboxes — core fields always require a value).
 */
export function propertyOptionsFor(
  schema: DataSourceProperty[],
  propertyType: MappedPropertyType,
  allowUnassign: boolean,
): PropertyOption[] {
  const matches = schema
    .filter((p) => p.type === propertyType)
    .map((p) => ({ name: p.name, label: p.name }));
  return allowUnassign ? [{ name: null, label: UNASSIGN_LABEL }, ...matches] : matches;
}

// --- Daily field rows ---------------------------------------------------------

export type DailyFieldKey = 'date' | 'feeling' | 'diary' | 'tracked' | HabitKey;

export type DailyFieldRow = {
  key: DailyFieldKey;
  label: string;
  /** Habit rows carry their emoji icon; core fields don't. */
  icon?: string;
  propertyType: MappedPropertyType;
  /** Assigned Notion column name; null only possible for unmapped habits. */
  currentName: string | null;
  /** Core fields (date/feeling/diary/tracked) always have a value — no "unassign" option. */
  isHabit: boolean;
};

/** Row descriptors for the Daily mapping property list, in Notion DB order. */
export function dailyFieldRows(daily: DailyMapping): DailyFieldRow[] {
  const rows: DailyFieldRow[] = [
    {
      key: 'date',
      label: '日付',
      propertyType: 'date',
      currentName: daily.properties.date,
      isHabit: false,
    },
    {
      key: 'feeling',
      label: '気分',
      propertyType: 'select',
      currentName: daily.properties.feeling,
      isHabit: false,
    },
    {
      key: 'diary',
      label: '日記',
      propertyType: 'rich_text',
      currentName: daily.properties.diary,
      isHabit: false,
    },
    {
      key: 'tracked',
      label: 'Tracked',
      propertyType: 'rich_text',
      currentName: daily.properties.tracked,
      isHabit: false,
    },
  ];
  for (const habit of HABITS) {
    rows.push({
      key: habit.key,
      label: habit.label,
      icon: habit.icon,
      propertyType: 'checkbox',
      currentName: daily.properties.habits[habit.key] ?? null,
      isHabit: true,
    });
  }
  return rows;
}

/** Apply a property-picker selection to a Daily mapping. `null` only valid for habit keys. */
export function withDailyProperty(
  daily: DailyMapping,
  key: DailyFieldKey,
  propertyName: string | null,
): DailyMapping {
  if (key === 'date' || key === 'feeling' || key === 'diary' || key === 'tracked') {
    if (propertyName == null) return daily; // core fields can't be unassigned
    return { ...daily, properties: { ...daily.properties, [key]: propertyName } };
  }
  const habits = { ...daily.properties.habits };
  if (propertyName == null) delete habits[key];
  else habits[key] = propertyName;
  return { ...daily, properties: { ...daily.properties, habits } };
}

// --- Reflection field rows -----------------------------------------------------

export type ReflectionFieldKey =
  | 'name'
  | 'date'
  | 'type'
  | 'good'
  | 'problem'
  | 'tryNext'
  | 'nextGoal';

export type ReflectionFieldRow = {
  key: ReflectionFieldKey;
  label: string;
  propertyType: MappedPropertyType;
  currentName: string;
};

/** Row descriptors for the Reflection (KPT) mapping property list. */
export function reflectionFieldRows(reflection: ReflectionMapping): ReflectionFieldRow[] {
  return [
    { key: 'name', label: 'Name', propertyType: 'title', currentName: reflection.properties.name },
    { key: 'date', label: 'Date', propertyType: 'date', currentName: reflection.properties.date },
    { key: 'type', label: 'Type', propertyType: 'select', currentName: reflection.properties.type },
    {
      key: 'good',
      label: 'よかったこと',
      propertyType: 'rich_text',
      currentName: reflection.properties.good,
    },
    {
      key: 'problem',
      label: 'よくなかったこと',
      propertyType: 'rich_text',
      currentName: reflection.properties.problem,
    },
    {
      key: 'tryNext',
      label: 'トライできること',
      propertyType: 'rich_text',
      currentName: reflection.properties.tryNext,
    },
    {
      key: 'nextGoal',
      label: '次の具体目標',
      propertyType: 'rich_text',
      currentName: reflection.properties.nextGoal,
    },
  ];
}

/** All Reflection fields are required — a picker selection is always a concrete column name. */
export function withReflectionProperty(
  reflection: ReflectionMapping,
  key: ReflectionFieldKey,
  propertyName: string,
): ReflectionMapping {
  return { ...reflection, properties: { ...reflection.properties, [key]: propertyName } };
}
