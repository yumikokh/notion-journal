import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { customPrompt, loadCustomPrompt, saveCustomPrompt } from '@/features/settings/prompt-storage';
import { useJournalFeatures } from '@/features/storage/use-journal-home';

import { aiProvider } from '../provider';
import {
  MAX_RULES,
  loadWritingStyle,
  resetWritingStyleCache,
  saveWritingStyle,
} from '../writing-style';

import { WritingStyleScreen } from './writing-style-screen';

jest.mock('expo-secure-store', () => ({}));
jest.mock('@/features/storage/use-journal-home', () => ({ useJournalFeatures: jest.fn() }));

let renderer: ReactTestRenderer;
const show = (provider: 'device' | 'claude') =>
  act(async () => {
    await aiProvider.save(provider);
    renderer = TestRenderer.create(<WritingStyleScreen />);
  });
const shown = () => JSON.stringify(renderer.toJSON());
const options = () =>
  renderer.root.findAll((node) => node.props.accessibilityRole === 'radio' && !!node.props.onPress);
const labels = () => options().map((node) => node.props.accessibilityLabel);
const checked = () =>
  options()
    .filter((node) => node.props.accessibilityState.checked)
    .map((node) => node.props.accessibilityLabel);
const choose = (label: string) =>
  act(async () =>
    options()
      .find((node) => node.props.accessibilityLabel === label)!
      .props.onPress(),
  );
const field = (label: string) =>
  renderer.root.find((node) => node.props.accessibilityLabel === label && !!node.props.onChangeText);
const type = (label: string, text: string) =>
  act(async () => field(label).props.onChangeText(text));
const press = (label: string) =>
  act(async () =>
    renderer.root
      .find(
        (node) =>
          (node.props.label === label || node.props.accessibilityLabel === label) &&
          !!node.props.onPress,
      )
      .props.onPress(),
  );

beforeEach(async () => {
  await AsyncStorage.clear();
  aiProvider.reset();
  resetWritingStyleCache();
  customPrompt.reset();
  jest
    .mocked(useJournalFeatures)
    .mockReturnValue({ diary: true } as ReturnType<typeof useJournalFeatures>);
});

afterEach(() => act(async () => renderer.unmount()));

it('saves the tone and length, and shows how they read', async () => {
  await show('claude');
  expect(checked()).toEqual(['おまかせ', 'ふつう']);
  expect(shown()).toMatch('家で本を読んだ。');
  await choose('です・ます');
  await choose('短め');
  expect(checked()).toEqual(['です・ます', '短め']);
  expect(shown()).toMatch('うれしかったです。');
  expect(shown()).not.toMatch('家で本を読んだ。');
  expect(await loadWritingStyle()).toEqual({ tone: 'polite', length: 'short', rules: [] });
});

it('adds, corrects and removes rules one at a time', async () => {
  await saveWritingStyle({ tone: null, length: null, rules: ['短く'] });
  await show('claude');
  await press('ルールを足す');
  await type('ルール2', '「ぼく」と書く');
  await type('ルール1', 'もっと短く');
  expect((await loadWritingStyle()).rules).toEqual(['もっと短く', '「ぼく」と書く']);

  await press('ルール1を消す');
  expect(field('ルール1').props.value).toBe('「ぼく」と書く');
  expect((await loadWritingStyle()).rules).toEqual(['「ぼく」と書く']);
});

it('drops a rule left empty', async () => {
  await show('claude');
  await press('ルールを足す');
  await act(async () => field('ルール1').props.onBlur());
  expect(renderer.root.findAll((node) => node.props.accessibilityLabel === 'ルール1')).toEqual([]);
  expect((await loadWritingStyle()).rules).toEqual([]);
});

it('stops at as many rules as are sent', async () => {
  await saveWritingStyle({ tone: null, length: null, rules: Array(MAX_RULES).fill('短く') });
  await show('claude');
  expect(shown()).not.toMatch('ルールを足す');
});

it("offers only what the phone's own AI can follow, and keeps the rest for Claude", async () => {
  await saveWritingStyle({ tone: 'casual', length: 'long', rules: ['「ぼく」と書く'] });
  await show('device');
  expect(labels()).toEqual(['おまかせ', 'です・ます', 'だ・である', '短め', 'ふつう']);
  expect(checked()).toEqual(['おまかせ', 'ふつう']);
  expect(shown()).toMatch('Claudeを選んだときだけ使います');

  await choose('短め');
  expect(await loadWritingStyle()).toEqual({
    tone: 'casual',
    length: 'short',
    rules: ['「ぼく」と書く'],
  });
});

it('says so while only the own instructions are used for a day', async () => {
  await show('claude');
  const notice = 'だけを使っています';
  expect(shown()).not.toMatch(notice);
  await type('1日のまとめの指示', '俳句にして');
  expect(await loadCustomPrompt()).toBe('俳句にして');
  expect(shown()).toMatch(notice);

  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(({ style }) => style === 'destructive')?.onPress?.();
  });
  await press('標準の指示に戻す');
  alert.mockRestore();
  expect(await loadCustomPrompt()).toBeNull();
  expect(shown()).not.toMatch(notice);
});

it('leaves out the instructions for a day when there is no diary to put it in', async () => {
  await saveCustomPrompt('俳句にして');
  jest
    .mocked(useJournalFeatures)
    .mockReturnValue({ diary: false } as ReturnType<typeof useJournalFeatures>);
  await show('claude');
  expect(shown()).not.toMatch('1日のまとめの指示');
});
