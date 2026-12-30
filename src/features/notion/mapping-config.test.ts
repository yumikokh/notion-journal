import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it } from '@jest/globals';

import {
  EMPTY_MAPPING,
  dailyPropertyNames,
  loadNotionMapping,
  resetNotionMappingCache,
  saveNotionMapping,
  suggestDailyMapping,
  suggestReflectionMapping,
  toServerConfig,
  type DataSourceSummary,
  type NotionMapping,
} from './mapping-config';
import { PROPERTY_NAMES } from './types';

const STORAGE_KEY = 'notion-journal.notion_mapping';

const SAMPLE_MAPPING: NotionMapping = {
  daily: {
    dataSourceId: 'ds-daily',
    dataSourceName: 'My Daily',
    properties: {
      date: '日付',
      feeling: 'Mood',
      diary: 'Journal',
      tracked: 'Time',
      habits: { output: 'Write', exercise: 'Run' },
    },
  },
  reflection: {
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
  },
};

beforeEach(async () => {
  resetNotionMappingCache();
  await AsyncStorage.clear();
});

describe('loadNotionMapping / saveNotionMapping', () => {
  it('returns the empty mapping when nothing is stored', async () => {
    expect(await loadNotionMapping()).toEqual(EMPTY_MAPPING);
  });

  it('round-trips a fully populated mapping through AsyncStorage', async () => {
    await saveNotionMapping(SAMPLE_MAPPING);
    resetNotionMappingCache(); // force a re-read from storage
    expect(await loadNotionMapping()).toEqual(SAMPLE_MAPPING);
  });

  it('serves subsequent loads from the in-memory cache', async () => {
    await saveNotionMapping(SAMPLE_MAPPING);
    // Corrupt the backing store: the cached value must still be returned.
    await AsyncStorage.setItem(STORAGE_KEY, '{not-json');
    expect(await loadNotionMapping()).toEqual(SAMPLE_MAPPING);
  });

  it('falls back to the empty mapping on malformed JSON', async () => {
    await AsyncStorage.setItem(STORAGE_KEY, '{not-json');
    expect(await loadNotionMapping()).toEqual(EMPTY_MAPPING);
  });

  it('fills missing sections with null', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ daily: SAMPLE_MAPPING.daily }),
    );
    const mapping = await loadNotionMapping();
    expect(mapping.daily).toEqual(SAMPLE_MAPPING.daily);
    expect(mapping.reflection).toBeNull();
  });
});

describe('toServerConfig', () => {
  it('returns undefined when nothing is configured (legacy mode)', () => {
    expect(toServerConfig(EMPTY_MAPPING)).toBeUndefined();
  });

  it('omits null sections and strips display-only fields', () => {
    const config = toServerConfig({ daily: SAMPLE_MAPPING.daily, reflection: null });
    expect(config).toEqual({
      daily: {
        dataSourceId: 'ds-daily',
        properties: SAMPLE_MAPPING.daily?.properties,
      },
    });
    // dataSourceName is a client-side label; the server never sees it.
    expect(config).not.toHaveProperty('daily.dataSourceName');
    expect(config).not.toHaveProperty('reflection');
  });

  it('includes weeklyType in the reflection section', () => {
    const config = toServerConfig({ daily: null, reflection: SAMPLE_MAPPING.reflection });
    expect(config).toEqual({
      reflection: {
        dataSourceId: 'ds-reflection',
        properties: SAMPLE_MAPPING.reflection?.properties,
        weeklyType: 'WeeklyReview',
      },
    });
  });
});

describe('suggestDailyMapping', () => {
  const source = (properties: DataSourceSummary['properties']): DataSourceSummary => ({
    id: 'ds-1',
    title: 'Daily Journal',
    properties,
  });

  it('matches known property names case-insensitively', () => {
    const suggested = suggestDailyMapping(
      source([
        { name: 'date', type: 'date' },
        { name: 'FEELING', type: 'select' },
        { name: 'Diary', type: 'rich_text' },
        { name: 'Tracked', type: 'rich_text' },
      ]),
    );
    expect(suggested.dataSourceId).toBe('ds-1');
    expect(suggested.dataSourceName).toBe('Daily Journal');
    expect(suggested.properties.date).toBe('date');
    expect(suggested.properties.feeling).toBe('FEELING');
    expect(suggested.properties.diary).toBe('Diary');
    expect(suggested.properties.tracked).toBe('Tracked');
  });

  it('matches Japanese aliases (日付 / 気分 / 日記)', () => {
    const suggested = suggestDailyMapping(
      source([
        { name: '日付', type: 'date' },
        { name: '気分', type: 'select' },
        { name: '日記', type: 'rich_text' },
      ]),
    );
    expect(suggested.properties.date).toBe('日付');
    expect(suggested.properties.feeling).toBe('気分');
    expect(suggested.properties.diary).toBe('日記');
  });

  it('falls back to the first property of the right type for unknown names', () => {
    const suggested = suggestDailyMapping(
      source([
        { name: 'Created', type: 'date' },
        { name: 'Mood', type: 'select' },
        { name: 'Notes', type: 'rich_text' },
        { name: 'Toggl', type: 'rich_text' },
      ]),
    );
    expect(suggested.properties.date).toBe('Created');
    expect(suggested.properties.feeling).toBe('Mood');
    expect(suggested.properties.diary).toBe('Notes');
    // tracked skips the property already claimed by diary.
    expect(suggested.properties.tracked).toBe('Toggl');
  });

  it('keeps legacy defaults when the schema has no candidate at all', () => {
    const suggested = suggestDailyMapping(source([{ name: 'Name', type: 'title' }]));
    expect(suggested.properties.date).toBe('Date');
    expect(suggested.properties.feeling).toBe('Feeling');
    expect(suggested.properties.diary).toBe('Diary');
    expect(suggested.properties.tracked).toBe('Tracked');
  });

  it('maps only the habit checkboxes whose label matches (no type fallback)', () => {
    const suggested = suggestDailyMapping(
      source([
        { name: 'Exercise', type: 'checkbox' },
        { name: 'book', type: 'checkbox' },
        { name: 'Meditation', type: 'checkbox' }, // unrelated → must not be guessed
      ]),
    );
    expect(suggested.properties.habits).toEqual({ exercise: 'Exercise', book: 'book' });
  });
});

describe('suggestReflectionMapping', () => {
  it('matches known names and fills weeklyType', () => {
    const suggested = suggestReflectionMapping({
      id: 'ds-r',
      title: 'Reflection',
      properties: [
        { name: 'Name', type: 'title' },
        { name: 'Date', type: 'date' },
        { name: 'Type', type: 'select' },
        { name: 'よかったこと', type: 'rich_text' },
        { name: 'よくなかったこと', type: 'rich_text' },
        { name: 'トライできること', type: 'rich_text' },
        { name: '次の具体目標', type: 'rich_text' },
      ],
    });
    expect(suggested).toEqual({
      dataSourceId: 'ds-r',
      dataSourceName: 'Reflection',
      properties: {
        name: 'Name',
        date: 'Date',
        type: 'Type',
        good: 'よかったこと',
        problem: 'よくなかったこと',
        tryNext: 'トライできること',
        nextGoal: '次の具体目標',
      },
      weeklyType: 'Weekly',
    });
  });

  it('assigns rich_text properties positionally when names are unknown', () => {
    const suggested = suggestReflectionMapping({
      id: 'ds-r',
      title: 'KPT',
      properties: [
        { name: 'Field A', type: 'rich_text' },
        { name: 'Field B', type: 'rich_text' },
        { name: 'Field C', type: 'rich_text' },
        { name: 'Field D', type: 'rich_text' },
      ],
    });
    expect(suggested.properties.good).toBe('Field A');
    expect(suggested.properties.problem).toBe('Field B');
    expect(suggested.properties.tryNext).toBe('Field C');
    expect(suggested.properties.nextGoal).toBe('Field D');
  });

  it('prefers English aliases (Keep/Problem/Try/Next) over position', () => {
    const suggested = suggestReflectionMapping({
      id: 'ds-r',
      title: 'KPT',
      properties: [
        { name: 'Try', type: 'rich_text' },
        { name: 'Keep', type: 'rich_text' },
        { name: 'Problem', type: 'rich_text' },
        { name: 'Next', type: 'rich_text' },
      ],
    });
    expect(suggested.properties.good).toBe('Keep');
    expect(suggested.properties.problem).toBe('Problem');
    expect(suggested.properties.tryNext).toBe('Try');
    expect(suggested.properties.nextGoal).toBe('Next');
  });
});

describe('dailyPropertyNames', () => {
  it('returns the legacy PROPERTY_NAMES when no daily mapping is stored', () => {
    expect(dailyPropertyNames(EMPTY_MAPPING)).toBe(PROPERTY_NAMES);
  });

  it('uses mapped names and falls back per-habit for unmapped checkboxes', () => {
    const names = dailyPropertyNames(SAMPLE_MAPPING);
    expect(names.feeling).toBe('Mood');
    expect(names.diary).toBe('Journal');
    expect(names.tracked).toBe('Time');
    expect(names.output).toBe('Write');
    expect(names.exercise).toBe('Run');
    // Habits absent from the mapping keep their legacy names.
    expect(names.book).toBe(PROPERTY_NAMES.book);
    expect(names.design).toBe(PROPERTY_NAMES.design);
    expect(names.english).toBe(PROPERTY_NAMES.english);
  });
});
