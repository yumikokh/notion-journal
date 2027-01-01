import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { TextInput } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { aiProvider } from '../provider';
import { loadWritingStyle, saveWritingStyle } from '../writing-style';

import { WritingStyleCard } from './writing-style-card';

jest.mock('expo-secure-store', () => ({}));

let renderer: ReactTestRenderer;
const show = (provider: 'device' | 'claude') =>
  act(async () => {
    await aiProvider.save(provider);
    renderer = TestRenderer.create(<WritingStyleCard />);
  });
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

beforeEach(async () => {
  await AsyncStorage.clear();
  aiProvider.reset();
});

afterEach(() => act(async () => renderer.unmount()));

it('saves what is chosen and written', async () => {
  await show('claude');
  expect(checked()).toEqual(['おまかせ', 'ふつう']);
  await choose('話しことば');
  await choose('くわしく');
  await act(async () => renderer.root.findByType(TextInput).props.onChangeText('「ぼく」と書く'));
  expect(checked()).toEqual(['話しことば', 'くわしく']);
  expect(await loadWritingStyle()).toEqual({
    tone: 'casual',
    length: 'long',
    wish: '「ぼく」と書く',
  });
});

it("offers only what the phone's own AI can follow, and keeps the rest for Claude", async () => {
  await saveWritingStyle({ tone: 'casual', length: 'long', wish: '「ぼく」と書く' });
  await show('device');
  expect(labels()).toEqual(['おまかせ', 'です・ます', 'だ・である', '短め', 'ふつう']);
  expect(checked()).toEqual(['おまかせ', 'ふつう']);
  expect(renderer.root.findAllByType(TextInput)).toHaveLength(0);

  await choose('短め');
  expect(await loadWritingStyle()).toEqual({
    tone: 'casual',
    length: 'short',
    wish: '「ぼく」と書く',
  });
});
