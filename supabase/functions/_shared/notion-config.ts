// Per-request Notion mapping config.
//
// The client stores which data sources and property names to use
// (AsyncStorage `notion-journal.notion_mapping`) and ships them on every
// call as `body.config`. Functions merge that partial config over the
// legacy defaults (env vars → hardcoded dev-workspace values) so requests
// without a config keep the original single-user behavior.

export type DailyPropertyNames = {
  date: string;
  feeling: string;
  diary: string;
  tracked: string;
  /** app habit key (output/book/…) → Notion checkbox property name */
  habits: Record<string, string>;
};

export type DailyConfig = {
  dataSourceId: string;
  properties: DailyPropertyNames;
};

export type ReflectionPropertyNames = {
  name: string;
  date: string;
  type: string;
  good: string;
  problem: string;
  tryNext: string;
  nextGoal: string;
};

export type ReflectionConfig = {
  dataSourceId: string;
  properties: ReflectionPropertyNames;
  /** `Type` select value that marks a weekly entry. */
  weeklyType: string;
};

/** Shape of `body.config` as sent by the client. All fields optional. */
export type RequestNotionConfig = {
  daily?: Partial<DailyConfig> & { properties?: Partial<DailyPropertyNames> };
  reflection?: Partial<ReflectionConfig> & {
    properties?: Partial<ReflectionPropertyNames>;
  };
};

const DEFAULT_DAILY_PROPERTIES: DailyPropertyNames = {
  date: 'Date',
  feeling: 'Feeling',
  diary: 'Diary',
  tracked: 'Tracked',
  habits: {
    output: 'Output',
    book: 'Book',
    design: 'Design',
    english: 'English',
    exercise: 'Exercise',
  },
};

const DEFAULT_REFLECTION_PROPERTIES: ReflectionPropertyNames = {
  name: 'Name',
  date: 'Date',
  type: 'Type',
  good: 'よかったこと',
  problem: 'よくなかったこと',
  tryNext: 'トライできること',
  nextGoal: '次の具体目標',
};

// Original dev-workspace data sources; kept as the last fallback so the
// pre-multi-user deployment keeps working with no env / config at all.
const LEGACY_DAILY_DATA_SOURCE_ID = '9d854c37-a54c-835f-b449-876db44cf666';
const LEGACY_REFLECTION_DATA_SOURCE_ID = '13954c37-a54c-81dd-99a8-000be2d63f12';

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

export function resolveDailyConfig(config: RequestNotionConfig | undefined): DailyConfig {
  const raw = config?.daily;
  const props = raw?.properties;
  const habits =
    props?.habits && typeof props.habits === 'object'
      ? (props.habits as Record<string, string>)
      : DEFAULT_DAILY_PROPERTIES.habits;
  return {
    dataSourceId:
      str(raw?.dataSourceId) ??
      Deno.env.get('NOTION_DB_ID') ??
      LEGACY_DAILY_DATA_SOURCE_ID,
    properties: {
      date: str(props?.date) ?? DEFAULT_DAILY_PROPERTIES.date,
      feeling: str(props?.feeling) ?? DEFAULT_DAILY_PROPERTIES.feeling,
      diary: str(props?.diary) ?? DEFAULT_DAILY_PROPERTIES.diary,
      tracked: str(props?.tracked) ?? DEFAULT_DAILY_PROPERTIES.tracked,
      habits,
    },
  };
}

export function resolveReflectionConfig(
  config: RequestNotionConfig | undefined,
): ReflectionConfig {
  const raw = config?.reflection;
  const props = raw?.properties;
  return {
    dataSourceId:
      str(raw?.dataSourceId) ??
      Deno.env.get('NOTION_REFLECTION_DB_ID') ??
      LEGACY_REFLECTION_DATA_SOURCE_ID,
    properties: {
      name: str(props?.name) ?? DEFAULT_REFLECTION_PROPERTIES.name,
      date: str(props?.date) ?? DEFAULT_REFLECTION_PROPERTIES.date,
      type: str(props?.type) ?? DEFAULT_REFLECTION_PROPERTIES.type,
      good: str(props?.good) ?? DEFAULT_REFLECTION_PROPERTIES.good,
      problem: str(props?.problem) ?? DEFAULT_REFLECTION_PROPERTIES.problem,
      tryNext: str(props?.tryNext) ?? DEFAULT_REFLECTION_PROPERTIES.tryNext,
      nextGoal: str(props?.nextGoal) ?? DEFAULT_REFLECTION_PROPERTIES.nextGoal,
    },
    weeklyType: str(raw?.weeklyType) ?? 'Weekly',
  };
}
