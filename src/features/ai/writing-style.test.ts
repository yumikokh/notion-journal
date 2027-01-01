import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, expect, it } from '@jest/globals';

import {
  DEFAULT_STYLE,
  loadWritingStyle,
  saveWritingStyle,
  usableStyle,
  wishInstructions,
  type WritingStyle,
} from './writing-style';

const FULL: WritingStyle = { tone: 'casual', length: 'long', wish: '「ぼく」と書く' };

beforeEach(() => AsyncStorage.clear());

it('remembers the style', async () => {
  expect(await loadWritingStyle()).toEqual(DEFAULT_STYLE);
  await saveWritingStyle(FULL);
  expect(await loadWritingStyle()).toEqual(FULL);
});

it.each(['{', '{"tone":"rude","length":3,"wish":null}'])(
  'falls back to the usual style when %s is stored',
  async (raw) => {
    await AsyncStorage.setItem('nikki.writing_style', raw);
    expect(await loadWritingStyle()).toEqual(DEFAULT_STYLE);
  },
);

it("asks the phone's own AI only for what it can do", () => {
  expect(usableStyle(FULL, 'claude')).toEqual(FULL);
  expect(usableStyle(FULL, 'device')).toEqual(DEFAULT_STYLE);
  const simple: WritingStyle = { tone: 'polite', length: 'short', wish: '' };
  expect(usableStyle(simple, 'device')).toEqual(simple);
});

it('passes a wish on in the words of the user, and nothing without one', () => {
  expect(wishInstructions({ ...DEFAULT_STYLE, wish: ' \n' })).toBe('');
  const text = wishInstructions(FULL);
  expect(text).toMatch('「ぼく」と書く');
  expect(text).toMatch('書かれていないことは足さない');
});
