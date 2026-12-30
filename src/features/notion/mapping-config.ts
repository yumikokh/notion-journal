/**
 * User-configurable Notion mapping: which data sources back the Daily /
 * Reflection journals and which property names map to each app field.
 *
 * Persisted in AsyncStorage (`notion-journal.notion_mapping`, per
 * DATA_MODEL.md) and shipped to Edge Functions as `body.config` on every
 * Notion-touching call. `null` sections mean "not configured" — the
 * server then falls back to its legacy env/default mapping, so the
 * original single-user setup keeps working untouched.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { HABITS, type HabitKey } from '@/features/journal/draft';

import { PROPERTY_NAMES } from './types';

const STORAGE_KEY = 'notion-journal.notion_mapping';

export type DailyMapping = {
  dataSourceId: string;
  dataSourceName: string;
  properties: {
    date: string;
    feeling: string;
    diary: string;
    tracked: string;
    /** app habit key → Notion checkbox property name (unmapped = absent) */
    habits: Partial<Record<HabitKey, string>>;
  };
};

export type ReflectionMapping = {
  dataSourceId: string;
  dataSourceName: string;
  properties: {
    name: string;
    date: string;
    type: string;
    good: string;
    problem: string;
    tryNext: string;
    nextGoal: string;
  };
  /** `Type` select value that marks a weekly entry. */
  weeklyType: string;
};

export type NotionMapping = {
  daily: DailyMapping | null;
  reflection: ReflectionMapping | null;
};

export const EMPTY_MAPPING: NotionMapping = { daily: null, reflection: null };

// --- Persistence ----------------------------------------------------------

let cache: NotionMapping | null = null;

export async function loadNotionMapping(): Promise<NotionMapping> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return (cache = EMPTY_MAPPING);
    const parsed = JSON.parse(raw) as Partial<NotionMapping>;
    return (cache = {
      daily: parsed.daily ?? null,
      reflection: parsed.reflection ?? null,
    });
  } catch {
    return (cache = EMPTY_MAPPING);
  }
}

export async function saveNotionMapping(mapping: NotionMapping): Promise<void> {
  cache = mapping;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mapping));
}

export async function clearNotionMapping(): Promise<void> {
  cache = null;
  await AsyncStorage.removeItem(STORAGE_KEY);
}

/** Test helper — reset the in-memory cache between cases. */
export function resetNotionMappingCache(): void {
  cache = null;
}

// --- Server payload -------------------------------------------------------

/**
 * The `config` object attached to Edge Function request bodies. Matches
 * `RequestNotionConfig` in supabase/functions/_shared/notion-config.ts.
 * Returns undefined when nothing is configured (legacy mode).
 */
export function toServerConfig(
  mapping: NotionMapping,
): Record<string, unknown> | undefined {
  const config: Record<string, unknown> = {};
  if (mapping.daily) {
    config.daily = {
      dataSourceId: mapping.daily.dataSourceId,
      properties: mapping.daily.properties,
    };
  }
  if (mapping.reflection) {
    config.reflection = {
      dataSourceId: mapping.reflection.dataSourceId,
      properties: mapping.reflection.properties,
      weeklyType: mapping.reflection.weeklyType,
    };
  }
  return Object.keys(config).length > 0 ? config : undefined;
}

// --- Auto-detection -------------------------------------------------------

/** One property of a Notion data source schema, as returned by the server. */
export type DataSourceProperty = { name: string; type: string };

export type DataSourceSummary = {
  id: string;
  title: string;
  properties: DataSourceProperty[];
};

function findByName(
  props: DataSourceProperty[],
  type: string,
  candidates: string[],
): string | undefined {
  const lower = candidates.map((c) => c.toLowerCase());
  return props.find(
    (p) => p.type === type && lower.includes(p.name.toLowerCase()),
  )?.name;
}

function firstOfType(
  props: DataSourceProperty[],
  type: string,
  exclude: (string | undefined)[] = [],
): string | undefined {
  return props.find((p) => p.type === type && !exclude.includes(p.name))?.name;
}

/**
 * Propose a Daily mapping from a data source schema: exact/known names
 * first, then the first property of the right type. Habit checkboxes are
 * matched by the habit's English label only — a wrong guess there would
 * silently write to someone's unrelated checkbox.
 */
export function suggestDailyMapping(source: DataSourceSummary): DailyMapping {
  const props = source.properties;
  const date =
    findByName(props, 'date', ['Date', '日付']) ?? firstOfType(props, 'date') ?? 'Date';
  const feeling =
    findByName(props, 'select', ['Feeling', '気分']) ??
    firstOfType(props, 'select') ??
    'Feeling';
  const diary =
    findByName(props, 'rich_text', ['Diary', '日記', 'Highlight']) ??
    firstOfType(props, 'rich_text') ??
    'Diary';
  const tracked =
    findByName(props, 'rich_text', ['Tracked']) ??
    firstOfType(props, 'rich_text', [diary]) ??
    'Tracked';

  const habits: Partial<Record<HabitKey, string>> = {};
  for (const habit of HABITS) {
    const match = findByName(props, 'checkbox', [habit.label]);
    if (match) habits[habit.key] = match;
  }

  return {
    dataSourceId: source.id,
    dataSourceName: source.title,
    properties: { date, feeling, diary, tracked, habits },
  };
}

/** Propose a Reflection (KPT) mapping from a data source schema. */
export function suggestReflectionMapping(source: DataSourceSummary): ReflectionMapping {
  const props = source.properties;
  const rich = (candidates: string[], fallbackIndex: number): string => {
    const byName = findByName(props, 'rich_text', candidates);
    if (byName) return byName;
    const richProps = props.filter((p) => p.type === 'rich_text');
    return richProps[fallbackIndex]?.name ?? candidates[0];
  };
  return {
    dataSourceId: source.id,
    dataSourceName: source.title,
    properties: {
      name: firstOfType(props, 'title') ?? 'Name',
      date: findByName(props, 'date', ['Date', '日付']) ?? firstOfType(props, 'date') ?? 'Date',
      type:
        findByName(props, 'select', ['Type', '種別']) ??
        firstOfType(props, 'select') ??
        'Type',
      good: rich(['よかったこと', 'Good', 'Keep'], 0),
      problem: rich(['よくなかったこと', 'Problem'], 1),
      tryNext: rich(['トライできること', 'Try'], 2),
      nextGoal: rich(['次の具体目標', 'Next'], 3),
    },
    weeklyType: 'Weekly',
  };
}

/** Widened PROPERTY_NAMES shape: same keys, arbitrary Notion column names. */
export type DailyPropertyNameMap = Record<keyof typeof PROPERTY_NAMES, string>;

/**
 * Property names for parsing/serializing Daily pages on the client.
 * Falls back to the legacy hardcoded names when no mapping is stored.
 */
export function dailyPropertyNames(mapping: NotionMapping): DailyPropertyNameMap {
  const daily = mapping.daily;
  if (!daily) return PROPERTY_NAMES;
  return {
    feeling: daily.properties.feeling,
    diary: daily.properties.diary,
    tracked: daily.properties.tracked,
    output: daily.properties.habits.output ?? PROPERTY_NAMES.output,
    book: daily.properties.habits.book ?? PROPERTY_NAMES.book,
    design: daily.properties.habits.design ?? PROPERTY_NAMES.design,
    english: daily.properties.habits.english ?? PROPERTY_NAMES.english,
    exercise: daily.properties.habits.exercise ?? PROPERTY_NAMES.exercise,
  };
}
