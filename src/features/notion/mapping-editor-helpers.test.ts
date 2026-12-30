import { describe, expect, it } from '@jest/globals';

import { journalFixture } from '@/testing/journal-fixture';

import {
  columnsOfType,
  dailyFields,
  isColumnMissing,
  reflectionFields,
  withDailyField,
  withHabit,
  withReflectionField,
} from './mapping-editor-helpers';

const { daily, reflection } = journalFixture();
const source = {
  id: 'ds',
  title: 'Daily',
  properties: [
    { name: 'Date', type: 'date' },
    { name: 'Output', type: 'checkbox' },
    { name: '瞑想', type: 'checkbox' },
    { name: 'Exercise', type: 'checkbox' },
  ],
};

it('lists every field with the column in use', () => {
  expect(dailyFields(daily).map(({ key, current }) => [key, current])).toEqual([
    ['date', 'Date'],
    ['feeling', 'Feeling'],
    ['diary', 'Diary'],
    ['tasks', 'Tasks'],
  ]);
  expect(reflectionFields(reflection)).toHaveLength(6);
});

it('notices columns that were renamed in Notion', () => {
  expect(isColumnMissing(source, 'Feeling')).toBe(true);
  expect(isColumnMissing(source, 'Date')).toBe(false);
  expect(isColumnMissing(source, null)).toBe(false);
  expect(isColumnMissing(undefined, 'Feeling')).toBe(false); // not loaded yet
});

describe('withDailyField', () => {
  it('switches a feature off, but never the date', () => {
    expect(withDailyField(daily, 'feeling', null).properties.feeling).toBeNull();
    expect(withDailyField(daily, 'date', null)).toBe(daily);
  });

  it('keeps the tasks database in step with the relation', () => {
    const other = { name: 'やること', type: 'relation', relatedDataSourceId: 'ds-other' };
    expect(withDailyField(daily, 'tasks', other)).toMatchObject({
      properties: { tasks: 'やること' },
      tasksDataSourceId: 'ds-other',
    });
    expect(withDailyField(daily, 'tasks', null).tasksDataSourceId).toBeNull();
    expect(withDailyField(daily, 'diary', null).tasksDataSourceId).toBe(daily.tasksDataSourceId);
  });
});

it('keeps habits in the order Notion has them, and drops deleted ones', () => {
  expect(columnsOfType(source, 'checkbox')).toHaveLength(3);
  expect(withHabit(daily, source, '瞑想', true).properties.habits).toEqual([
    'Output',
    '瞑想',
    'Exercise',
  ]);
  const stale = { ...daily, properties: { ...daily.properties, habits: ['Deleted', 'Output'] } };
  expect(withHabit(stale, source, 'Output', false).properties.habits).toEqual([]);
});

it('learns the weekly option along with the type column', () => {
  const type = { name: '種類', type: 'select', options: ['月次', '週次'] };
  expect(withReflectionField(reflection, 'type', type)).toMatchObject({
    properties: { type: '種類' },
    weeklyType: '週次',
  });
  expect(withReflectionField(reflection, 'type', null).properties.type).toBeNull();
  expect(withReflectionField(reflection, 'date', null)).toBe(reflection);
});
