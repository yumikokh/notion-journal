import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, expect, it } from '@jest/globals';

import {
  DEFAULT_STYLE,
  MAX_RULES,
  describeStyle,
  loadWritingStyle,
  resetWritingStyleCache,
  ruleInstructions,
  saveWritingStyle,
  usableStyle,
  type WritingStyle,
} from './writing-style';

const FULL: WritingStyle = {
  tone: 'casual',
  length: 'long',
  rules: ['「ぼく」と書く', '食べたものは必ず入れる'],
};
const KEY = 'nikki.writing_style';

beforeEach(async () => {
  await AsyncStorage.clear();
  resetWritingStyleCache();
});

it('remembers the style after a restart', async () => {
  expect(await loadWritingStyle()).toEqual(DEFAULT_STYLE);
  await saveWritingStyle(FULL);
  resetWritingStyleCache();
  expect(await loadWritingStyle()).toEqual(FULL);
});

it.each(['{', 'null', '{"tone":"rude","length":3,"rules":[" ",5]}', '{"wish":null}'])(
  'falls back to the usual style when %s is stored',
  async (raw) => {
    await AsyncStorage.setItem(KEY, raw);
    expect(await loadWritingStyle()).toEqual(DEFAULT_STYLE);
  },
);

it('keeps what was written when there was a single field for it', async () => {
  await AsyncStorage.setItem(KEY, '{"tone":"plain","length":null,"wish":"「ぼく」と書く"}');
  expect(await loadWritingStyle()).toEqual({ tone: 'plain', length: null, rules: ['「ぼく」と書く'] });
});

it('never sends more rules than fit', async () => {
  await saveWritingStyle({ ...DEFAULT_STYLE, rules: Array(MAX_RULES + 5).fill('短く') });
  expect((await loadWritingStyle()).rules).toHaveLength(MAX_RULES);
});

it("asks the phone's own AI only for what it can do", () => {
  expect(usableStyle(FULL, 'claude')).toEqual(FULL);
  expect(usableStyle(FULL, 'device')).toEqual(DEFAULT_STYLE);
  const simple: WritingStyle = { tone: 'polite', length: 'short', rules: [] };
  expect(usableStyle(simple, 'device')).toEqual(simple);
});

it('says in a few words what is in use', () => {
  expect(describeStyle(DEFAULT_STYLE, 'claude')).toBe('おまかせ');
  expect(describeStyle(FULL, 'claude')).toBe('話しことば・くわしく・ルール2件');
  expect(describeStyle(FULL, 'device')).toBe('おまかせ');
});

it('passes the rules on in the words of the user, and nothing without any', () => {
  expect(ruleInstructions(DEFAULT_STYLE)).toBe('');
  const text = ruleInstructions({ ...FULL, rules: ['「ぼく」と書く', '二行に\nわたるルール'] });
  expect(text).toMatch('- 「ぼく」と書く\n- 二行に わたるルール');
  expect(text).toMatch('書かれていないことは足さない');
});
