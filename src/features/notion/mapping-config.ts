/**
 * Which Notion data sources back the journal, and which of their columns
 * back each app field. Chosen by the user during onboarding (or filled in
 * by the template), editable in Settings, stored on this device only.
 *
 * `null` for a field means the user has no column for it; the matching
 * feature then doesn't appear in the app at all. That is what lets someone
 * else's database — with none of the author's columns — still work.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { FEELINGS } from '@/features/journal/feelings';

const STORAGE_KEY = 'notion-journal.notion_mapping';

export type DailyMapping = {
  dataSourceId: string;
  dataSourceName: string;
  properties: {
    date: string;
    feeling: string | null;
    diary: string | null;
    /** Relation to the user's tasks; read only. */
    tasks: string | null;
    /** Checkbox columns tracked as habits, in display order. */
    habits: string[];
  };
  /** Data source the `tasks` relation points at. */
  tasksDataSourceId: string | null;
};

export type ReflectionMapping = {
  dataSourceId: string;
  dataSourceName: string;
  properties: {
    date: string;
    /** Select that tells weekly pages from others; null = every page is weekly. */
    type: string | null;
    good: string | null;
    problem: string | null;
    tryNext: string | null;
    nextGoal: string | null;
  };
  /** `type` option that marks a weekly entry. */
  weeklyType: string;
};

export type NotionMapping = {
  daily: DailyMapping | null;
  reflection: ReflectionMapping | null;
};

export const EMPTY_MAPPING: NotionMapping = { daily: null, reflection: null };

// --- Persistence ------------------------------------------------------------

type Listener = () => void;

let current: NotionMapping | undefined; // undefined = not read yet
const listeners = new Set<Listener>();

function publish(next: NotionMapping): void {
  current = next;
  listeners.forEach((listener) => listener());
}

export async function loadNotionMapping(): Promise<NotionMapping> {
  if (current) return current;
  let stored = EMPTY_MAPPING;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) stored = parseMapping(JSON.parse(raw));
  } catch {
    // Unreadable settings are treated as "not set up yet".
  }
  // A save may have landed while the read was in flight.
  if (!current) publish(stored);
  return current ?? stored;
}

export async function saveNotionMapping(mapping: NotionMapping): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mapping));
  publish(mapping);
}

export async function clearNotionMapping(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
  publish(EMPTY_MAPPING);
}

/** Synchronous view for `useSyncExternalStore`; undefined until first read. */
export function peekNotionMapping(): NotionMapping | undefined {
  return current;
}

export function subscribeNotionMapping(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test helper — forget the in-memory copy between cases. */
export function resetNotionMappingCache(): void {
  current = undefined;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Validate a stored mapping; a section that lost its essentials is dropped. */
export function parseMapping(value: unknown): NotionMapping {
  if (typeof value !== 'object' || value === null) return EMPTY_MAPPING;
  const { daily, reflection } = value as {
    daily?: Partial<DailyMapping> | null;
    reflection?: Partial<ReflectionMapping> | null;
  };

  const dailyDate = text(daily?.properties?.date);
  const reflectionDate = text(reflection?.properties?.date);
  return {
    daily:
      daily?.dataSourceId && daily.properties && dailyDate
        ? {
            dataSourceId: daily.dataSourceId,
            dataSourceName: daily.dataSourceName ?? '',
            properties: {
              date: dailyDate,
              feeling: text(daily.properties.feeling),
              diary: text(daily.properties.diary),
              tasks: text(daily.properties.tasks),
              habits: parseHabits(daily.properties.habits),
            },
            tasksDataSourceId: text(daily.tasksDataSourceId),
          }
        : null,
    reflection:
      reflection?.dataSourceId && reflection.properties && reflectionDate
        ? {
            dataSourceId: reflection.dataSourceId,
            dataSourceName: reflection.dataSourceName ?? '',
            properties: {
              date: reflectionDate,
              type: text(reflection.properties.type),
              good: text(reflection.properties.good),
              problem: text(reflection.properties.problem),
              tryNext: text(reflection.properties.tryNext),
              nextGoal: text(reflection.properties.nextGoal),
            },
            weeklyType: reflection.weeklyType ?? DEFAULT_WEEKLY_TYPE,
          }
        : null,
  };
}

/** Habits used to be stored as `{ appKey: columnName }`; accept both. */
function parseHabits(value: unknown): string[] {
  const names = Array.isArray(value)
    ? value
    : typeof value === 'object' && value !== null
      ? Object.values(value)
      : [];
  return names.filter((name): name is string => typeof name === 'string');
}

// --- Schema -----------------------------------------------------------------

/** One column of a Notion data source, reduced to what mapping needs. */
export type DataSourceProperty = {
  name: string;
  type: string;
  /** Option names, in Notion order (select / status). */
  options?: string[];
  /** Options in the status column's "complete" group. */
  completeOptions?: string[];
  /** Data source on the other end (relation). */
  relatedDataSourceId?: string;
};

export type DataSourceSummary = {
  id: string;
  title: string;
  properties: DataSourceProperty[];
};

// --- Suggestions ------------------------------------------------------------

const DEFAULT_WEEKLY_TYPE = 'Weekly';
const WEEKLY_OPTION = /weekly|週/i;

const DAILY_NAMES = {
  date: ['Date', '日付'],
  feeling: ['Feeling', '気分', 'Mood'],
  diary: ['Diary', '日記', 'Highlight', 'ハイライト', '要約'],
  tasks: ['Tasks', 'Task', 'タスク', 'やったこと'],
};

const REFLECTION_NAMES = {
  date: ['Date', '日付'],
  type: ['Type', '種別', '種類'],
  good: ['よかったこと', 'Good', 'Keep'],
  problem: ['よくなかったこと', 'Bad', 'Problem'],
  tryNext: ['トライできること', 'Try'],
  nextGoal: ['次の具体目標', '次の目標', 'Next'],
};

function findByName(
  props: DataSourceProperty[],
  type: string,
  candidates: string[],
): DataSourceProperty | undefined {
  // Candidates are ordered by preference, so search by candidate first.
  for (const candidate of candidates) {
    const match = props.find(
      (p) => p.type === type && p.name.toLowerCase() === candidate.toLowerCase(),
    );
    if (match) return match;
  }
  return undefined;
}

function firstOfType(props: DataSourceProperty[], type: string): DataSourceProperty | undefined {
  return props.find((p) => p.type === type);
}

/**
 * Propose a daily mapping. Returns null when the data source has no date
 * column, which the journal can't do without. The other columns are only
 * suggested on a name (or content) match: writing moods into somebody's
 * unrelated select would be worse than leaving the field empty.
 */
export function suggestDailyMapping(source: DataSourceSummary): DailyMapping | null {
  const props = source.properties;
  const date = findByName(props, 'date', DAILY_NAMES.date) ?? firstOfType(props, 'date');
  if (!date) return null;

  const feeling =
    findByName(props, 'select', DAILY_NAMES.feeling) ??
    props.find(
      (p) => p.type === 'select' && p.options?.some((o) => (FEELINGS as readonly string[]).includes(o)),
    );
  const tasks = findByName(props, 'relation', DAILY_NAMES.tasks);

  return {
    dataSourceId: source.id,
    dataSourceName: source.title,
    properties: {
      date: date.name,
      feeling: feeling?.name ?? null,
      diary: findByName(props, 'rich_text', DAILY_NAMES.diary)?.name ?? null,
      tasks: tasks?.name ?? null,
      habits: props.filter((p) => p.type === 'checkbox').map((p) => p.name),
    },
    tasksDataSourceId: tasks?.relatedDataSourceId ?? null,
  };
}

/** Propose a weekly-reflection mapping; null without a date column. */
export function suggestReflectionMapping(source: DataSourceSummary): ReflectionMapping | null {
  const props = source.properties;
  const date = findByName(props, 'date', REFLECTION_NAMES.date) ?? firstOfType(props, 'date');
  if (!date) return null;

  const type = findByName(props, 'select', REFLECTION_NAMES.type);
  const field = (candidates: string[]) => findByName(props, 'rich_text', candidates)?.name ?? null;

  return {
    dataSourceId: source.id,
    dataSourceName: source.title,
    properties: {
      date: date.name,
      type: type?.name ?? null,
      good: field(REFLECTION_NAMES.good),
      problem: field(REFLECTION_NAMES.problem),
      tryNext: field(REFLECTION_NAMES.tryNext),
      nextGoal: field(REFLECTION_NAMES.nextGoal),
    },
    weeklyType: weeklyOptionOf(type),
  };
}

/** The select option that marks weekly pages, e.g. "Weekly" or "週次". */
export function weeklyOptionOf(type: DataSourceProperty | undefined): string {
  return type?.options?.find((o) => WEEKLY_OPTION.test(o)) ?? DEFAULT_WEEKLY_TYPE;
}

/**
 * Order data sources by how well they fit, so the right one is on top of
 * the picker. Ones that can't work (no date column) are left out.
 */
export function rankDataSources(
  sources: DataSourceSummary[],
  section: 'daily' | 'reflection',
): { source: DataSourceSummary; recommended: boolean }[] {
  const score = (source: DataSourceSummary): number => {
    if (section === 'daily') {
      const mapping = suggestDailyMapping(source);
      if (!mapping) return -1;
      const { feeling, diary, tasks } = mapping.properties;
      return (feeling ? 2 : 0) + (diary ? 2 : 0) + (tasks ? 1 : 0);
    }
    const mapping = suggestReflectionMapping(source);
    if (!mapping) return -1;
    const { good, problem, tryNext, nextGoal } = mapping.properties;
    return [good, problem, tryNext, nextGoal].filter(Boolean).length;
  };

  const scored = sources
    .map((source) => ({ source, score: score(source) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score);
  const best = scored[0]?.score ?? 0;
  return scored.map((entry) => ({
    source: entry.source,
    recommended: entry.score >= 2 && entry.score === best,
  }));
}

/**
 * Fill in a whole mapping for a new user. A database is only picked when it
 * is the single best fit; between equals (say, one journal per year) the
 * choice is theirs.
 */
export function suggestMapping(sources: DataSourceSummary[]): NotionMapping {
  const onlyBest = (section: 'daily' | 'reflection'): DataSourceSummary | null => {
    const best = rankDataSources(sources, section).filter((entry) => entry.recommended);
    return best.length === 1 ? best[0].source : null;
  };
  const daily = onlyBest('daily');
  const reflection = onlyBest('reflection');
  return {
    daily: daily && suggestDailyMapping(daily),
    reflection: reflection && suggestReflectionMapping(reflection),
  };
}

// --- Habits -----------------------------------------------------------------

/** A habit as the app shows it; `key` is what cached entries are keyed by. */
export type HabitDef = { key: string; name: string };

/**
 * Habits used to be a fixed set of five stored under lowercase keys, and
 * calendar display settings on people's devices still refer to them.
 */
const LEGACY_HABIT_KEYS: Record<string, string> = {
  Output: 'output',
  Book: 'book',
  Design: 'design',
  English: 'english',
  Exercise: 'exercise',
};

export function habitKey(columnName: string): string {
  return LEGACY_HABIT_KEYS[columnName] ?? columnName;
}

export function habitsOf(daily: DailyMapping | null): HabitDef[] {
  return (daily?.properties.habits ?? []).map((name) => ({ key: habitKey(name), name }));
}
