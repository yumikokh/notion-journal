/**
 * What the mapping editor shows and how a choice changes the mapping, kept
 * apart from the components so it can be tested on its own.
 */

import {
  weeklyOptionOf,
  type DailyMapping,
  type DataSourceProperty,
  type DataSourceSummary,
  type ReflectionMapping,
} from './mapping-config';

export type DailyFieldKey = 'date' | 'feeling' | 'diary' | 'tasks';
export type ReflectionFieldKey = 'date' | 'type' | 'good' | 'problem' | 'tryNext' | 'nextGoal';

export type FieldRow<Key extends string> = {
  key: Key;
  label: string;
  /** The Notion property type that fits this field. */
  type: string;
  /** Column in use; null = the feature is off. */
  current: string | null;
  /** The app can't work without this one, so it can't be turned off. */
  required: boolean;
};

export function dailyFields({ properties }: DailyMapping): FieldRow<DailyFieldKey>[] {
  return [
    { key: 'date', label: '日付', type: 'date', current: properties.date, required: true },
    { key: 'feeling', label: '気分', type: 'select', current: properties.feeling, required: false },
    { key: 'diary', label: '1日の要約', type: 'rich_text', current: properties.diary, required: false },
    { key: 'tasks', label: 'やったこと', type: 'relation', current: properties.tasks, required: false },
  ];
}

export function reflectionFields({
  properties,
}: ReflectionMapping): FieldRow<ReflectionFieldKey>[] {
  const field = (key: ReflectionFieldKey, label: string): FieldRow<ReflectionFieldKey> => ({
    key,
    label,
    type: 'rich_text',
    current: properties[key],
    required: false,
  });
  return [
    { ...field('date', '日付'), type: 'date', required: true },
    { ...field('type', '種類（週・月）'), type: 'select' },
    field('good', 'よかったこと'),
    field('problem', 'よくなかったこと'),
    field('tryNext', 'トライできること'),
    field('nextGoal', '次の具体目標'),
  ];
}

export function columnsOfType(source: DataSourceSummary, type: string): DataSourceProperty[] {
  return source.properties.filter((property) => property.type === type);
}

/** The mapped column was renamed or deleted in Notion since it was chosen. */
export function isColumnMissing(
  source: DataSourceSummary | undefined,
  column: string | null,
): boolean {
  return (
    source !== undefined &&
    column !== null &&
    !source.properties.some((property) => property.name === column)
  );
}

export function withDailyField(
  daily: DailyMapping,
  key: DailyFieldKey,
  column: DataSourceProperty | null,
): DailyMapping {
  if (key === 'date') {
    return column
      ? { ...daily, properties: { ...daily.properties, date: column.name } }
      : daily;
  }
  return {
    ...daily,
    properties: { ...daily.properties, [key]: column?.name ?? null },
    tasksDataSourceId:
      key === 'tasks' ? (column?.relatedDataSourceId ?? null) : daily.tasksDataSourceId,
  };
}

/** Track (or stop tracking) a checkbox column, keeping Notion's column order. */
export function withHabit(
  daily: DailyMapping,
  source: DataSourceSummary,
  column: string,
  tracked: boolean,
): DailyMapping {
  const wanted = new Set(daily.properties.habits);
  if (tracked) wanted.add(column);
  else wanted.delete(column);
  const habits = columnsOfType(source, 'checkbox')
    .map((property) => property.name)
    .filter((name) => wanted.has(name));
  return { ...daily, properties: { ...daily.properties, habits } };
}

export function withReflectionField(
  reflection: ReflectionMapping,
  key: ReflectionFieldKey,
  column: DataSourceProperty | null,
): ReflectionMapping {
  if (key === 'date') {
    return column
      ? { ...reflection, properties: { ...reflection.properties, date: column.name } }
      : reflection;
  }
  return {
    ...reflection,
    properties: { ...reflection.properties, [key]: column?.name ?? null },
    weeklyType: key === 'type' && column ? weeklyOptionOf(column) : reflection.weeklyType,
  };
}
