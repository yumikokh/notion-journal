import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { aiProvider } from '@/features/ai/provider';
import { resetNotionMappingCache, saveNotionMapping } from '@/features/notion/mapping-config';
import { connectWithToken } from '@/features/notion/session';
import { resetCredentialsCache } from '@/features/notion/token-store';
import { outbox } from '@/features/outbox/instance';
import type { DeviceStore } from '@/features/storage/device-store';
import { resetJournalHomeCache, saveJournalHome } from '@/features/storage/home';
import { AiError } from '@/lib/ai-error';
import { queryClient } from '@/lib/query-client';
import { journalFixture, onDate } from '@/testing/journal-fixture';
import { memoryDevice } from '@/testing/memory-device';

import { loadDigest } from './digest-store';
import { finishLastWeek, finishWeek, resetWeekDigestSince } from './finish-week';
import { makeDigest } from './make-digest';
import { weekItems } from './week-items';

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
const mockKeychain = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockKeychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockKeychain.set(key, value),
  deleteItemAsync: async (key: string) => void mockKeychain.delete(key),
}));

const WEEK = { start: '2026-06-08', end: '2026-06-14' };
const NEXT_MONDAY = new Date(2026, 5, 15, 9);
const ANSWER = '【まとめ】\n企画書が通った。\n【仕事】[1][3]\n月曜に直して、金曜に通った。\n【くらし】[2]\n傘を忘れた。';

const write = (date: string, text: string, feeling: '(TT)' | null = null) =>
  outbox.addPost(date, { time: '10:00', feeling, text });
const pageOf = async () => (await mockDevice.readReflection(WEEK))?.bodyMarkdown ?? '';

async function writeWeek() {
  await write('2026-06-08', '企画書を直した。');
  await write('2026-06-09', '傘を忘れた。');
  await write('2026-06-10', '会議が長引いた。', '(TT)');
  await write('2026-06-12', '企画書が通った。');
  await outbox.flush();
}

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
  jest.setSystemTime(NEXT_MONDAY);
  await AsyncStorage.clear();
  resetJournalHomeCache();
  resetNotionMappingCache();
  resetWeekDigestSince();
  resetCredentialsCache();
  mockKeychain.clear();
  aiProvider.reset();
  queryClient.clear();
  await saveJournalHome('device');
  mockDevice = (await memoryDevice()).device;
  mockAsk.mockReset().mockResolvedValue(ANSWER);
});

afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
});

describe('with Claude', () => {
  beforeEach(() => aiProvider.save('claude'));

  it('keeps what the AI made of the week, once', async () => {
    await writeWeek();
    await finishWeek(WEEK);
    await outbox.flush();
    const page = `企画書が通った。水曜に、しんどいことがあった。
**仕事**　月曜に直して、金曜に通った。
**くらし**　傘を忘れた。
水　会議が長引いた。`;
    expect(await pageOf()).toBe(page);
    expect(await loadDigest(WEEK.start)).toMatchObject({ page });

    await write('2026-06-13', '追記。');
    await outbox.flush();
    await finishWeek(WEEK);
    expect(await pageOf()).toBe(page);
    expect(mockAsk).toHaveBeenCalledTimes(1);
  });

  it('waits for another time when Claude cannot be reached', async () => {
    await writeWeek();
    mockAsk.mockRejectedValueOnce(new AiError('claude', 'offline', ''));
    await expect(finishWeek(WEEK)).rejects.toMatchObject({ code: 'offline' });
    expect(await pageOf()).toBe('');
    await finishWeek(WEEK);
    await outbox.flush();
    expect(await pageOf()).toMatch('**仕事**');
  });

  it('keeps the words as they are when Claude can do nothing with them', async () => {
    await writeWeek();
    mockAsk.mockRejectedValue(new AiError('claude', 'refused', ''));
    await finishWeek(WEEK);
    await outbox.flush();
    expect(await pageOf()).toMatch('月　企画書を直した。\n火　傘を忘れた。');
    expect(mockAsk).toHaveBeenCalledTimes(1);
  });

  it('is paid for once when the screen asks at the same time', async () => {
    const items = weekItems(
      [
        { date: '2026-06-08', text: 'a' },
        { date: '2026-06-09', text: 'b' },
        { date: '2026-06-10', text: 'c' },
      ].map(({ date, text }) => ({
        pageId: date,
        date,
        feeling: null,
        feelingColor: null,
        icon: null,
        habits: {},
        taskIds: [],
        diary: text,
        coverUrl: null,
      })),
      {},
    );
    const both = await Promise.all([makeDigest(WEEK.start, items), makeDigest(WEEK.start, items)]);
    expect(both[0]?.lead).toBe('企画書が通った。');
    expect(both[1]).toBe(both[0]);
    await makeDigest(WEEK.start, items);
    expect(mockAsk).toHaveBeenCalledTimes(1);
    await makeDigest(WEEK.start, items.slice(1));
    expect(mockAsk).toHaveBeenCalledTimes(2);
  });
});

it('lists the week without an AI, with the habits it had', async () => {
  await mockDevice.saveHabits(['散歩', '自炊']);
  await writeWeek();
  await outbox.patchDay('2026-06-08', { habits: { 散歩: true } });
  await finishWeek(WEEK);
  await outbox.flush();
  expect(mockAsk).not.toHaveBeenCalled();
  expect(await pageOf()).toBe(`気分は「かなしい」が1日。散歩は1日できた。
月　企画書を直した。
火　傘を忘れた。
水　会議が長引いた。
金　企画書が通った。
**習慣**　散歩1日`);
});

it('leaves a page alone that has words of its own', async () => {
  await writeWeek();
  await mockDevice.saveReflection(WEEK, {}, '自分で書いた。');
  await finishWeek(WEEK);
  expect(await pageOf()).toBe('自分で書いた。');
  expect(await loadDigest(WEEK.start)).toMatchObject({ page: '' });
});

it('does nothing about a week that is not over, or has nothing in it', async () => {
  await finishWeek(WEEK);
  expect(await pageOf()).toBe('');
  await writeWeek();
  jest.setSystemTime(new Date(2026, 5, 14, 23));
  await finishWeek(WEEK);
  expect(await pageOf()).toBe('');
});

describe('by itself', () => {
  it('begins with the week in which it came to be', async () => {
    await writeWeek();
    await finishLastWeek(); // the first time, on the Monday after
    await finishLastWeek();
    expect(await pageOf()).toBe('');
  });

  it('keeps the week once it is over', async () => {
    jest.setSystemTime(new Date(2026, 5, 12, 20));
    await finishLastWeek();
    await writeWeek();
    await finishLastWeek();
    expect(await pageOf()).toBe('');
    jest.setSystemTime(NEXT_MONDAY);
    await finishLastWeek();
    await outbox.flush();
    expect(await pageOf()).toMatch('月　企画書を直した。');
  });
});

describe('in Notion', () => {
  let fixture: ReturnType<typeof journalFixture>;
  const realFetch = globalThis.fetch;

  beforeEach(async () => {
    fixture = journalFixture();
    globalThis.fetch = fixture.notion.fetch;
    await saveJournalHome('notion');
    await connectWithToken('secret-ok');
    fixture.notion.addPage(
      fixture.daily.dataSourceId,
      { Date: onDate('2026-06-08') },
      { body: ['**10:00** 企画書を直した。'] },
    );
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('makes a page on the Sunday', async () => {
    const { notion, daily, reflection } = fixture;
    await saveNotionMapping({ daily, reflection });
    await finishWeek(WEEK);
    await outbox.flush();
    const [page] = notion.pagesOf(reflection.dataSourceId);
    expect(page.properties.Date).toMatchObject(onDate('2026-06-14'));
    expect(notion.bodyOf(page.id)).toBe('書いたのは1日。\n月　企画書を直した。');
  });

  it('writes nothing when there is no database for it', async () => {
    const { notion, daily } = fixture;
    await saveNotionMapping({ daily, reflection: null });
    await finishWeek(WEEK);
    expect(notion.writes()).toEqual([]);
    expect(await loadDigest(WEEK.start)).toMatchObject({ page: null });
  });
});
