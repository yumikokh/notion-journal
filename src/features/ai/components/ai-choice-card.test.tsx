import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { Alert, TextInput, type AlertButton } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { PillButton } from '@/components/pill-button';
import { AiError } from '@/lib/ai-error';

import { checkClaudeKey } from '../claude-client';
import { aiProvider } from '../provider';

import { AiChoiceCard } from './ai-choice-card';

let mockAvailability = 'available';
jest.mock('@/lib/on-device-ai', () => ({ useDeviceAiAvailability: () => mockAvailability }));
jest.mock('../claude-client', () => ({ checkClaudeKey: jest.fn() }));
const mockRetry = jest.fn(async () => undefined);
jest.mock('@/features/auto-summary/sync', () => ({ retryWithNewAi: () => mockRetry() }));
const mockKeychain = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockKeychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockKeychain.set(key, value),
  deleteItemAsync: async (key: string) => void mockKeychain.delete(key),
}));

const check = jest.mocked(checkClaudeKey);
let renderer: ReactTestRenderer;
const shown = () => JSON.stringify(renderer.toJSON());
const show = () =>
  act(async () => {
    renderer = TestRenderer.create(<AiChoiceCard />);
  });
const choose = (title: string) =>
  act(async () =>
    renderer.root
      .findAll((node) => node.props.accessibilityRole === 'radio' && !!node.props.onPress)
      .find((node) => String(node.props.accessibilityLabel).startsWith(title))!
      .props.onPress(),
  );
const type = (text: string) =>
  act(async () => renderer.root.findByType(TextInput).props.onChangeText(text));
const agree = () =>
  act(async () =>
    renderer.root.findByProps({ label: '同意してClaudeを使う' }).props.onPress(),
  );

beforeEach(async () => {
  await AsyncStorage.clear();
  aiProvider.reset();
  mockKeychain.clear();
  mockRetry.mockClear();
  check.mockReset().mockResolvedValue();
  mockAvailability = 'available';
  await show();
});

afterEach(() => act(async () => renderer.unmount()));

it('explains what is sent, and sends nothing until the user has agreed', async () => {
  expect(shown()).not.toMatch('同意して');
  await choose('Claude');
  for (const word of ['Anthropic', '予定', '30日', '料金', '自動']) expect(shown()).toMatch(word);
  expect(await aiProvider.load()).toBe('device');

  expect(renderer.root.findByType(PillButton).props.disabled).toBe(true);
  await type('sk-ant-test');
  await agree();
  expect(await aiProvider.load()).toBe('claude');
  expect(shown()).not.toMatch('同意して');
  expect(shown()).not.toMatch('sk-ant-test');
  expect(mockRetry).toHaveBeenCalledTimes(1);
});

it('stays on the phone when the key does not work, and says why', async () => {
  check.mockRejectedValueOnce(new AiError('claude', 'badKey', ''));
  await choose('Claude');
  await type('sk-ant-wrong');
  await agree();
  expect(shown()).toMatch('このAPIキーは使えませんでした');
  expect(await aiProvider.load()).toBe('device');
});

it('asks again before going back to Claude, but not for the key', async () => {
  await choose('Claude');
  await type('sk-ant-test');
  await agree();
  await choose('このiPhoneのAI');
  expect(await aiProvider.load()).toBe('device');

  await choose('Claude');
  expect(renderer.root.findAllByType(TextInput)).toHaveLength(0);
  expect(await aiProvider.load()).toBe('device');
  await agree();
  expect(await aiProvider.load()).toBe('claude');
});

it('forgets the key and stops using Claude', async () => {
  await choose('Claude');
  await type('sk-ant-test');
  await agree();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const forget = renderer.root.findAll(
    (node) => node.props.accessibilityRole === 'button' && !!node.props.onPress,
  );
  await act(async () => forget[forget.length - 1].props.onPress());
  const buttons = alert.mock.calls[0][2] as AlertButton[];
  await act(async () => buttons[1].onPress!());
  expect(mockKeychain.size).toBe(0);
  expect(await aiProvider.load()).toBe('device');
});

it('asks for the key again when it is gone', async () => {
  await act(async () => aiProvider.save('claude'));
  expect(renderer.root.findAllByType(TextInput)).toHaveLength(1);
});

it('offers Claude on a phone without an AI of its own', async () => {
  mockAvailability = 'unsupported';
  await act(async () => renderer.update(<AiChoiceCard />));
  expect(shown()).toMatch('使わない');
  expect(shown()).toMatch('Claude');
});
