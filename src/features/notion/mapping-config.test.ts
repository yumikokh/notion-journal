import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { journalFixture } from '@/testing/journal-fixture';

import {
  EMPTY_MAPPING,
  clearNotionMapping,
  habitsOf,
  loadNotionMapping,
  parseMapping,
  peekNotionMapping,
  rankDataSources,
  resetNotionMappingCache,
  saveNotionMapping,
  subscribeNotionMapping,
  suggestDailyMapping,
  suggestMapping,
  suggestReflectionMapping,
  type DataSourceSummary,
} from './mapping-config';
import { listDataSources } from './workspace-api';

const STORAGE_KEY = 'notion-journal.notion_mapping';
const { daily, reflection } = journalFixture();
const mapping = { daily, reflection };

beforeEach(async () => {
  resetNotionMappingCache();
  await AsyncStorage.clear();
});

const source = (
  properties: DataSourceSummary['properties'],
  title = 'Daily',
): DataSourceSummary => ({ id: `ds-${title}`, title, properties });

describe('storage', () => {
  it('survives a restart', async () => {
    await saveNotionMapping(mapping);
    resetNotionMappingCache();
    expect(await loadNotionMapping()).toEqual(mapping);
  });

  it('is "not set up" when nothing readable is stored', async () => {
    expect(await loadNotionMapping()).toEqual(EMPTY_MAPPING);
    resetNotionMappingCache();
    await AsyncStorage.setItem(STORAGE_KEY, '{not-json');
    expect(await loadNotionMapping()).toEqual(EMPTY_MAPPING);
  });

  it('tells subscribers about changes', async () => {
    const listener = jest.fn();
    const unsubscribe = subscribeNotionMapping(listener);
    await saveNotionMapping(mapping);
    expect(peekNotionMapping()).toEqual(mapping);
    await clearNotionMapping();
    expect(peekNotionMapping()).toEqual(EMPTY_MAPPING);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });
});

describe('parseMapping', () => {
  it('reads habits stored by earlier versions', () => {
    const old = {
      daily: {
        ...daily,
        properties: { ...daily.properties, habits: { output: 'Output', exercise: 'Run' } },
      },
    };
    expect(parseMapping(old).daily?.properties.habits).toEqual(['Output', 'Run']);
  });

  it('drops a section that cannot work', () => {
    expect(parseMapping({ daily: { ...daily, properties: {} }, reflection })).toEqual({
      daily: null,
      reflection,
    });
    expect(parseMapping('nonsense')).toEqual(EMPTY_MAPPING);
  });
});

describe('suggestDailyMapping', () => {
  it('recognizes Japanese names and takes every checkbox as a habit', () => {
    const suggested = suggestDailyMapping(
      source([
        { name: '日付', type: 'date' },
        { name: '気分', type: 'select' },
        { name: '日記', type: 'rich_text' },
        { name: 'タスク', type: 'relation', relatedDataSourceId: 'ds-tasks' },
        { name: '瞑想', type: 'checkbox' },
        { name: '散歩', type: 'checkbox' },
      ]),
    );
    expect(suggested).toMatchObject({
      properties: {
        date: '日付',
        feeling: '気分',
        diary: '日記',
        tasks: 'タスク',
        habits: ['瞑想', '散歩'],
      },
      tasksDataSourceId: 'ds-tasks',
    });
  });

  it('leaves unrelated columns alone instead of guessing', () => {
    const suggested = suggestDailyMapping(
      source([
        { name: 'Created', type: 'date' },
        { name: 'Priority', type: 'select', options: ['High', 'Low'] },
        { name: 'Notes', type: 'rich_text' },
      ]),
    );
    expect(suggested?.properties).toEqual({
      date: 'Created',
      feeling: null,
      diary: null,
      tasks: null,
      habits: [],
    });
  });

  it('recognizes a mood column by its options', () => {
    const suggested = suggestDailyMapping(
      source([
        { name: 'Date', type: 'date' },
        { name: 'きもち', type: 'select', options: ['(^^)', '(TT)'] },
      ]),
    );
    expect(suggested?.properties.feeling).toBe('きもち');
  });

  it('is null without a date column', () => {
    expect(suggestDailyMapping(source([{ name: 'Name', type: 'title' }]))).toBeNull();
  });
});

describe('suggestReflectionMapping', () => {
  it('knows Keep / Problem / Try, and what the weekly option is called', () => {
    expect(
      suggestReflectionMapping(
        source([
          { name: 'Date', type: 'date' },
          { name: 'Type', type: 'select', options: ['月次', '週次'] },
          { name: 'Try', type: 'rich_text' },
          { name: 'Keep', type: 'rich_text' },
          { name: 'Problem', type: 'rich_text' },
        ]),
      ),
    ).toMatchObject({
      properties: { good: 'Keep', problem: 'Problem', tryNext: 'Try', nextGoal: null },
      weeklyType: '週次',
    });
  });
});

describe('choosing among databases', () => {
  it('sets up a real workspace without any help', async () => {
    const fixture = journalFixture();
    expect(suggestMapping(await listDataSources(fixture.client))).toEqual({
      daily: fixture.daily,
      reflection: fixture.reflection,
    });
  });

  it('puts the best fit first and hides what cannot work', () => {
    const plain = source([{ name: 'Date', type: 'date' }], 'Plain');
    const journal = source(
      [
        { name: 'Date', type: 'date' },
        { name: 'Feeling', type: 'select' },
      ],
      'Journal',
    );
    const undated = source([{ name: 'Name', type: 'title' }], 'Undated');
    expect(rankDataSources([plain, undated, journal], 'daily')).toEqual([
      { source: journal, recommended: true },
      { source: plain, recommended: false },
    ]);
  });

  it('does not decide between two that fit equally well', () => {
    const columns = [
      { name: 'Date', type: 'date' },
      { name: 'Feeling', type: 'select' },
    ];
    const years = [source(columns, '2025'), source(columns, '2026')];
    expect(suggestMapping(years).daily).toBeNull();
  });
});

it('keeps the storage keys habits have always had', () => {
  expect(habitsOf({ ...daily, properties: { ...daily.properties, habits: ['Output', '瞑想'] } })).toEqual([
    { key: 'output', name: 'Output' },
    { key: '瞑想', name: '瞑想' },
  ]);
  expect(habitsOf(null)).toEqual([]);
});
