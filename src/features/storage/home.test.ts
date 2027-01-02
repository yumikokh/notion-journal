import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, expect, it } from '@jest/globals';

import { journalFixture } from '@/testing/journal-fixture';

import { habitNameProblem } from './habit-names';
import { loadJournalHome, resetJournalHomeCache, saveJournalHome } from './home';
import { featuresOf } from './journal-features';

beforeEach(async () => {
  await AsyncStorage.clear();
  resetJournalHomeCache();
});

it('is Notion for everyone who set the app up before there was a choice', async () => {
  expect(await loadJournalHome()).toBe('notion');
});

it('remembers the device', async () => {
  await saveJournalHome('device');
  resetJournalHomeCache();
  expect(await loadJournalHome()).toBe('device');
});

it('offers everything on the device, and only mapped columns in Notion', () => {
  // A mapping saved while preparing the move doesn't change anything yet.
  const { daily, reflection } = journalFixture();
  const partly = {
    daily: { ...daily, properties: { ...daily.properties, feeling: null } },
    reflection: { ...reflection, properties: { ...reflection.properties, problem: null } },
  };
  expect(featuresOf('device', partly)).toEqual({
    feelings: true,
    diary: true,
    reflectionFields: ['good', 'problem', 'tryNext', 'nextGoal'],
  });
  expect(featuresOf('notion', partly)).toEqual({
    feelings: false,
    diary: true,
    reflectionFields: ['good', 'tryNext', 'nextGoal'],
  });
  expect(featuresOf('notion', { daily, reflection: null }).reflectionFields).toBeNull();
});

it('refuses habit names that could not become a column', () => {
  expect(habitNameProblem(' 散歩 ', ['運動'])).toBeNull();
  expect(habitNameProblem('  ', [])).not.toBeNull();
  expect(habitNameProblem('run', ['Run'])).toMatch('同じ名前');
  expect(habitNameProblem('日付', [])).toMatch('使えません');
  expect(habitNameProblem('あ'.repeat(21), [])).toMatch('20文字');
});
