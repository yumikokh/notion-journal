import { describe, expect, it } from '@jest/globals';

import type { DailyMapping, DataSourceProperty, ReflectionMapping } from './mapping-config';
import {
  UNASSIGN_LABEL,
  authTypeLabel,
  dailyFieldRows,
  propertyOptionsFor,
  reflectionFieldRows,
  withDailyProperty,
  withReflectionProperty,
} from './mapping-editor-helpers';

const DAILY: DailyMapping = {
  dataSourceId: 'ds-daily',
  dataSourceName: 'My Daily',
  properties: {
    date: '日付',
    feeling: 'Mood',
    diary: 'Journal',
    tracked: 'Time',
    habits: { output: 'Write', exercise: 'Run' },
  },
};

const REFLECTION: ReflectionMapping = {
  dataSourceId: 'ds-reflection',
  dataSourceName: 'My Reflection',
  properties: {
    name: 'Title',
    date: 'When',
    type: 'Kind',
    good: 'Keep',
    problem: 'Problem',
    tryNext: 'Try',
    nextGoal: 'Next',
  },
  weeklyType: 'WeeklyReview',
};

describe('authTypeLabel', () => {
  it('labels oauth', () => {
    expect(authTypeLabel('oauth')).toBe('OAuth');
  });
  it('labels internal token', () => {
    expect(authTypeLabel('internal')).toBe('トークン');
  });
  it('labels legacy env credentials', () => {
    expect(authTypeLabel('env')).toBe('開発環境の共有トークン');
  });
});

describe('propertyOptionsFor', () => {
  const schema: DataSourceProperty[] = [
    { name: 'Output', type: 'checkbox' },
    { name: 'Book', type: 'checkbox' },
    { name: 'Date', type: 'date' },
    { name: 'Notes', type: 'rich_text' },
  ];

  it('filters to the requested property type', () => {
    expect(propertyOptionsFor(schema, 'checkbox', false)).toEqual([
      { name: 'Output', label: 'Output' },
      { name: 'Book', label: 'Book' },
    ]);
  });

  it('prepends an unassign option when allowed', () => {
    const options = propertyOptionsFor(schema, 'checkbox', true);
    expect(options[0]).toEqual({ name: null, label: UNASSIGN_LABEL });
    expect(options).toHaveLength(3);
  });

  it('omits the unassign option for required fields', () => {
    const options = propertyOptionsFor(schema, 'date', false);
    expect(options).toEqual([{ name: 'Date', label: 'Date' }]);
  });

  it('returns an empty list when no property matches the type', () => {
    expect(propertyOptionsFor(schema, 'select', false)).toEqual([]);
  });
});

describe('dailyFieldRows', () => {
  it('lists core fields first, in Notion DB order', () => {
    const rows = dailyFieldRows(DAILY);
    expect(rows.slice(0, 4).map((r) => r.key)).toEqual(['date', 'feeling', 'diary', 'tracked']);
    expect(rows[0]).toMatchObject({ label: '日付', propertyType: 'date', currentName: '日付', isHabit: false });
    expect(rows[1]).toMatchObject({ label: '気分', propertyType: 'select', currentName: 'Mood' });
  });

  it('lists every habit with its icon/label and current assignment', () => {
    const rows = dailyFieldRows(DAILY);
    const output = rows.find((r) => r.key === 'output');
    const book = rows.find((r) => r.key === 'book');
    expect(output).toMatchObject({ label: 'Output', icon: '✍️', currentName: 'Write', isHabit: true });
    expect(book).toMatchObject({ label: 'Book', icon: '📚', currentName: null, isHabit: true });
  });
});

describe('withDailyProperty', () => {
  it('sets a core field', () => {
    const updated = withDailyProperty(DAILY, 'diary', 'Highlights');
    expect(updated.properties.diary).toBe('Highlights');
    // unrelated fields untouched
    expect(updated.properties.date).toBe(DAILY.properties.date);
    expect(updated.properties.habits).toEqual(DAILY.properties.habits);
  });

  it('ignores an attempt to unassign a core field', () => {
    const updated = withDailyProperty(DAILY, 'date', null);
    expect(updated).toBe(DAILY);
  });

  it('assigns a habit checkbox', () => {
    const updated = withDailyProperty(DAILY, 'book', 'Reading');
    expect(updated.properties.habits).toEqual({ output: 'Write', exercise: 'Run', book: 'Reading' });
    // original mapping is not mutated
    expect(DAILY.properties.habits).toEqual({ output: 'Write', exercise: 'Run' });
  });

  it('unassigns a previously-mapped habit checkbox', () => {
    const updated = withDailyProperty(DAILY, 'output', null);
    expect(updated.properties.habits).toEqual({ exercise: 'Run' });
  });
});

describe('reflectionFieldRows', () => {
  it('lists all seven fields with their current column names', () => {
    const rows = reflectionFieldRows(REFLECTION);
    expect(rows.map((r) => r.key)).toEqual([
      'name',
      'date',
      'type',
      'good',
      'problem',
      'tryNext',
      'nextGoal',
    ]);
    expect(rows.find((r) => r.key === 'good')).toMatchObject({
      label: 'よかったこと',
      propertyType: 'rich_text',
      currentName: 'Keep',
    });
  });
});

describe('withReflectionProperty', () => {
  it('sets a field and leaves others untouched', () => {
    const updated = withReflectionProperty(REFLECTION, 'problem', 'Issues');
    expect(updated.properties.problem).toBe('Issues');
    expect(updated.properties.good).toBe(REFLECTION.properties.good);
    expect(updated.weeklyType).toBe('WeeklyReview');
  });
});
