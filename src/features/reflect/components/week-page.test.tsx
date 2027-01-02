import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClientProvider } from '@tanstack/react-query';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { aiProvider } from '@/features/ai/provider';
import { outbox } from '@/features/outbox/instance';
import type { DeviceStore } from '@/features/storage/device-store';
import { resetJournalHomeCache, saveJournalHome } from '@/features/storage/home';
import { AiError } from '@/lib/ai-error';
import { queryClient } from '@/lib/query-client';
import { memoryDevice } from '@/testing/memory-device';

import { getWeekRange, shiftWeek } from '../week-range';
import { WeekPage } from './week-page';

const mockAsk = jest.fn<(instructions: string, prompt: string) => Promise<string>>();
jest.mock('@/features/ai/generate', () => ({
  generate: (instructions: string, prompt: string) => mockAsk(instructions, prompt),
  loadStyleForAi: async () => ({ tone: null, length: null, rules: [] }),
}));
let mockDevice: DeviceStore;
jest.mock('@/features/storage/device-db', () => ({
  openDeviceStore: async () => mockDevice,
  openTextIndex: () => Promise.reject(new Error('no search')),
}));
jest.mock('@/features/notifications/reschedule-from-cache', () => ({
  rescheduleFromCache: async () => {},
}));
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${mockIds++}` }));
jest.mock('expo-secure-store', () => ({ getItemAsync: async () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-image', () => ({ Image: () => null }));
let mockFocused: boolean;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));

/** A Sunday, so this week is all there, and the last one is over. */
const TODAY = new Date(2026, 5, 21);
const THIS_WEEK = getWeekRange(TODAY);
const LAST_WEEK = shiftWeek(THIS_WEEK, -1);
const LONG_AGO = shiftWeek(THIS_WEEK, -3);

const ANSWER = '【まとめ】\n企画書が通った。\n【仕事】[1][2]\n火曜に通った。';

/** Three posts for an AI to read and one it isn't given, from a Monday on. */
async function writeIn({ start }: { start: string }) {
  const day = (offset: number) =>
    `${start.slice(0, 8)}${String(Number(start.slice(8)) + offset).padStart(2, '0')}`;
  await outbox.addPost(day(0), { time: '09:00', feeling: '(- -)', text: '企画書を直した。' });
  await outbox.addPost(day(1), { time: '09:00', feeling: '(^^)', text: '企画書が通った。' });
  await outbox.addPost(day(2), { time: '09:00', feeling: '(TT)', text: '会議が長引いた。' });
  await outbox.addPost(day(3), { time: '09:00', feeling: null, text: 'プリンを買った。' });
  await outbox.flush();
}

// The app's own client forgets a mutation after a few minutes; here, that timer
// would keep the tests from ending.
queryClient.setDefaultOptions({
  ...queryClient.getDefaultOptions(),
  mutations: { gcTime: Infinity },
});

let renderer: ReactTestRenderer;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 6; i++) await new Promise((resolve) => setTimeout(resolve, 5));
  });
const view = (range = THIS_WEEK, active = true) => (
  <QueryClientProvider client={queryClient}>
    <WeekPage range={range} today={TODAY} width={390} active={active} />
  </QueryClientProvider>
);
async function show(range = THIS_WEEK, active = true) {
  act(() => {
    renderer = TestRenderer.create(view(range, active));
  });
  await settle();
}
type Json = ReturnType<ReactTestRenderer['toJSON']> | string;
const wordsOf = (node: Json): string =>
  typeof node === 'string'
    ? node
    : Array.isArray(node)
      ? node.map(wordsOf).join('')
      : (node?.children ?? []).map(wordsOf).join('');
/** The text on the screen, a line for each piece of it. */
const linesOf = (node: Json): string[] => {
  if (node === null || typeof node === 'string') return [];
  if (Array.isArray(node)) return node.flatMap(linesOf);
  return node.type === 'Text' ? [wordsOf(node)] : (node.children ?? []).flatMap(linesOf);
};
const shown = () => linesOf(renderer.toJSON()).join('\n');
/** The button or row that has the text in it. */
async function press(text: string) {
  const target = renderer.root
    .findAll((node) => typeof node.props.onPress === 'function')
    .findLast(
      (node) =>
        node.findAll(({ props }) => [props.children].flat().join('') === text).length > 0,
    );
  if (!target) throw new Error(`nothing to press with ${text}`);
  act(() => target.props.onPress());
  await settle();
}

beforeEach(async () => {
  jest.useFakeTimers({ now: TODAY, doNotFake: ['setTimeout', 'clearTimeout', 'nextTick', 'queueMicrotask', 'setImmediate'] });
  await AsyncStorage.clear();
  resetJournalHomeCache();
  aiProvider.reset();
  queryClient.clear();
  await saveJournalHome('device');
  mockDevice = (await memoryDevice()).device;
  mockAsk.mockReset().mockResolvedValue(ANSWER);
  mockFocused = true;
});
afterEach(() => {
  act(() => renderer.unmount());
  queryClient.clear();
  jest.useRealTimers();
});

describe('without an AI that can do it', () => {
  it('shows what was written by mood, and never asks', async () => {
    await writeIn(THIS_WEEK);
    await show();
    expect(shown()).toMatch('気分は「うれしい」、「つかれた」、「かなしい」が1日ずつ。');
    expect(shown()).toMatch(/うれしい\n火\n企画書が通った。/);
    expect(shown()).toMatch('気分をつけていないもの');
    expect(shown()).toMatch('今週の数字');
    expect(shown()).not.toMatch('AIで');
    expect(mockAsk).not.toHaveBeenCalled();
  });

  it('says so when nothing was written', async () => {
    await show();
    expect(shown()).toBe('今週は、まだ何も書いていません。書くと、ここにまとまります。');
  });

  it('shows the habits next to last week', async () => {
    await mockDevice.saveHabits(['散歩']);
    await outbox.patchDay(LAST_WEEK.start, { habits: { 散歩: true } });
    await writeIn(THIS_WEEK);
    await show();
    expect(shown()).toMatch('気分と習慣');
    const row = renderer.root.findAll(
      ({ props }) => props.accessibilityLabel === '散歩、0日。先週は1日',
    );
    expect(row.length).toBeGreaterThan(0);
  });
});

describe('with Claude', () => {
  beforeEach(() => aiProvider.save('claude'));

  it('puts this week together when it is opened', async () => {
    await writeIn(THIS_WEEK);
    await show();
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(shown()).toMatch('企画書が通った。水曜に、しんどいことがあった。');
    expect(shown()).toMatch('仕事\n火曜に通った。');
    expect(shown()).toMatch('しんどかった日（書いたまま）\n水\n会議が長引いた。');
    // What the topic is about is a tap away.
    expect(shown()).not.toMatch('企画書を直した。');
    await press('仕事');
    expect(shown()).toMatch('月\n企画書を直した。');
    // And so is what the AI said nothing about.
    await press('そのほか 1件');
    expect(shown()).toMatch('木\nプリンを買った。');
  });

  it('asks again only when there is something new', async () => {
    await writeIn(THIS_WEEK);
    await show();
    act(() => renderer.unmount());
    await show();
    expect(mockAsk).toHaveBeenCalledTimes(1);
    await act(() => outbox.addPost(THIS_WEEK.end, { time: '10:00', feeling: null, text: '鍋。' }));
    await settle();
    expect(mockAsk).toHaveBeenCalledTimes(2);
    expect(mockAsk.mock.lastCall![1]).toMatch('日 鍋。');
  });

  it('sends nothing for a page that is not on screen', async () => {
    await writeIn(THIS_WEEK);
    await show(THIS_WEEK, false);
    expect(mockAsk).not.toHaveBeenCalled();
    act(() => renderer.unmount());
    mockFocused = false;
    await show();
    expect(mockAsk).not.toHaveBeenCalled();
  });

  it('waits to be asked about an older week, and keeps the answer', async () => {
    await writeIn(LONG_AGO);
    await show(LONG_AGO);
    expect(mockAsk).not.toHaveBeenCalled();
    await press('AIでまとめる');
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(shown()).toMatch('仕事\n火曜に通った。');
    expect(shown()).not.toMatch('AIでまとめる');
    expect((await mockDevice.readReflection(LONG_AGO))?.bodyMarkdown).toMatch(
      '**仕事**　火曜に通った。',
    );
  });

  it('shows the words as they are when it fails, and lets the user try again', async () => {
    mockAsk.mockRejectedValueOnce(new AiError('claude', 'offline', ''));
    await writeIn(THIS_WEEK);
    await show();
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(shown()).toMatch('AIでまとめられませんでした。Claudeに届きませんでした。');
    expect(shown()).toMatch('プリンを買った。');
    await press('もう一度まとめる');
    expect(shown()).toMatch('仕事\n火曜に通った。');
  });

  it('does not offer what would end the same way', async () => {
    mockAsk.mockRejectedValue(new AiError('claude', 'refused', ''));
    await writeIn(THIS_WEEK);
    await show();
    expect(shown()).toMatch('この週は、AIではまとめられませんでした。');
    expect(shown()).not.toMatch('もう一度まとめる');
    expect(mockAsk).toHaveBeenCalledTimes(1);
  });
});

describe('a week that was reflected on before', () => {
  it('still shows the words of the user, and asks no AI', async () => {
    await aiProvider.save('claude');
    await writeIn(LAST_WEEK);
    await mockDevice.saveReflection(LAST_WEEK, { good: '歩いた' }, '自分で書いたまとめ。');
    await show(LAST_WEEK);
    expect(shown()).toMatch('自分で書いたまとめ。');
    expect(shown()).toMatch('よかったこと\n歩いた');
    expect(shown()).not.toMatch('できごと');
    expect(shown()).toMatch('この週の数字');
    expect(mockAsk).not.toHaveBeenCalled();
  });

  it('shows what was typed and never saved', async () => {
    await AsyncStorage.setItem(
      `nikki.reflection-draft.${LAST_WEEK.start}`,
      '{"fields":{"tryNext":"早寝"},"summary":""}',
    );
    await show(LAST_WEEK);
    expect(shown()).toMatch('保存していなかった下書き\nトライできること\n早寝');
  });
});
