import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient } from '@tanstack/react-query';

import { NotionApiError, NotionNetworkError } from '@/features/notion/client';
import { fetchDay, fetchEntries, forgetKnownPages } from '@/features/notion/journal-api';
import { pageToSnapshot } from '@/features/notion/mapping';
import { resetNotionMappingCache, saveNotionMapping } from '@/features/notion/mapping-config';
import { fetchWeeklyReflection } from '@/features/notion/reflection-api';
import { NotionNotReadyError, connectWithToken } from '@/features/notion/session';
import { resetCredentialsCache } from '@/features/notion/token-store';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import { emptyWeeklyReflection, type WeeklyReflection } from '@/features/reflect/weekly-reflection';
import { queryKeys } from '@/lib/query-keys';
import type { DeviceStore } from '@/features/storage/device-store';
import { resetJournalHomeCache, saveJournalHome } from '@/features/storage/home';
import { memoryDevice } from '@/testing/memory-device';
import { journalFixture, onDate, written } from '@/testing/journal-fixture';

import { applyDayPatch, classifyFailure, deliverOperation } from './deliver';
import type { DayOperation, PostOperation, ReflectionOperation } from './outbox';

const mockKeychain = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockKeychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockKeychain.set(key, value),
  deleteItemAsync: async (key: string) => void mockKeychain.delete(key),
}));

let mockDevice: DeviceStore;
jest.mock('@/features/storage/device-db', () => ({ openDeviceStore: async () => mockDevice }));

const DATE = '2026-06-10';
const base = { id: 'op', createdAt: '', attempts: 1, error: null, rejected: false };

let fixture: ReturnType<typeof journalFixture>;
let queryClient: QueryClient;
beforeEach(async () => {
  mockKeychain.clear();
  await AsyncStorage.clear();
  resetCredentialsCache();
  resetNotionMappingCache();
  resetJournalHomeCache();
  forgetKnownPages();
  fixture = journalFixture();
  globalThis.fetch = fixture.notion.fetch;
  await connectWithToken('secret-ok');
  await saveNotionMapping({ daily: fixture.daily, reflection: fixture.reflection });
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
});

/** Load the day and its month the way the screens do. */
async function fillCache(): Promise<void> {
  const { client, daily } = fixture;
  const day = await fetchDay(client, daily, DATE);
  if (day) {
    queryClient.setQueryData(
      queryKeys.day(DATE),
      pageToSnapshot(day.page, day.bodyMarkdown, DATE, daily),
    );
  }
  queryClient.setQueryData(
    queryKeys.month('2026-06'),
    await fetchEntries(client, daily, '2026-06-01', '2026-06-30'),
  );
}

const cachedDay = () => queryClient.getQueryData<TodayEntrySnapshot>(queryKeys.day(DATE));
const cachedMonth = () => queryClient.getQueryData<MonthEntry[]>(queryKeys.month('2026-06'));

describe('what the screens show after a delivery', () => {
  it('matches what Notion would answer, for a day that existed', async () => {
    fixture.notion.addPage(
      fixture.daily.dataSourceId,
      { Date: onDate(DATE), Diary: written('朝') },
      { body: ['メモ'] },
    );
    await fillCache();
    const post: PostOperation = {
      ...base,
      kind: 'post',
      date: DATE,
      post: { time: '10:00', feeling: '(^^)', text: '1\n2' },
    };
    const day: DayOperation = {
      ...base,
      kind: 'day',
      date: DATE,
      patch: { diary: '夜', habits: { exercise: true } },
    };
    await deliverOperation(queryClient, post);
    await deliverOperation(queryClient, day);
    const shown = { day: cachedDay(), month: cachedMonth() };
    queryClient.clear();
    await fillCache();
    expect(shown.month).toEqual(cachedMonth());
    expect({ ...shown.day, bodyMarkdown: '' }).toEqual({ ...cachedDay(), bodyMarkdown: '' });
    // The two spellings of a line break parse to the same post.
    expect(shown.day?.bodyMarkdown).toBe('メモ\n**10:00** (^^) 1<br>2');
  });

  it('adds a day that just got its first entry to the calendar', async () => {
    await fillCache();
    expect(cachedMonth()).toEqual([]);
    await deliverOperation(queryClient, { ...base, kind: 'day', date: DATE, patch: { feeling: '(TT)' } });
    expect(cachedMonth()).toMatchObject([{ date: DATE, feeling: '(TT)', feelingColor: 'blue' }]);
  });

  it('has the texts of the week read again after a post', async () => {
    const key = queryKeys.bodies('2026-06-08', ['page']);
    queryClient.setQueryData(key, {});
    await deliverOperation(queryClient, {
      ...base,
      kind: 'post',
      date: DATE,
      post: { time: '10:00', feeling: null, text: '雨' },
    });
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it('matches Notion for a reflection, too', async () => {
    const operation: ReflectionOperation = {
      ...base,
      kind: 'reflection',
      weekStart: '2026-06-08',
      weekEnd: '2026-06-14',
      fields: { good: '歩いた' },
      summary: '',
    };
    const key = queryKeys.reflection('2026-06-08');
    queryClient.setQueryData(key, {
      ...emptyWeeklyReflection('2026-06-08', '2026-06-14'),
      problem: '夜更かし',
    });
    await deliverOperation(queryClient, operation);
    expect(queryClient.getQueryData<WeeklyReflection>(key)).toMatchObject({
      good: '歩いた',
      problem: '夜更かし',
    });
    expect(
      await fetchWeeklyReflection(fixture.client, fixture.reflection, {
        start: '2026-06-08',
        end: '2026-06-14',
      }),
    ).toMatchObject({ good: '歩いた' });
  });
});

it('checks for an earlier arrival only when repeating a post', async () => {
  const operation: PostOperation = {
    ...base,
    kind: 'post',
    date: DATE,
    post: { time: '10:00', feeling: null, text: 'a' },
  };
  await deliverOperation(queryClient, operation);
  await deliverOperation(queryClient, { ...operation, attempts: 2 });
  const [page] = fixture.notion.pagesOf(fixture.daily.dataSourceId);
  expect(page.body).toEqual(['**10:00** a']);
});

describe('classifyFailure', () => {
  const api = (status: number) => new NotionApiError('op', status, 'code', 'detail');

  it('waits out what passes by itself', () => {
    for (const error of [new NotionNetworkError('op', 'x'), api(429), api(409), api(502)]) {
      expect(classifyFailure(error)).toBe('offline');
    }
  });

  it('asks the user about credentials, and only about those', () => {
    expect(classifyFailure(api(401))).toBe('auth');
    expect(classifyFailure(new NotionNotReadyError('connection'))).toBe('auth');
    expect(classifyFailure(new NotionNotReadyError('reflection'))).toBe('rejected');
    expect(classifyFailure(api(400))).toBe('rejected');
    expect(classifyFailure(api(403))).toBe('rejected');
  });
});

it('keeps the color a mood already has in Notion', () => {
  const entry = { ...emptyDay(), feeling: '(^^)' as const, feelingColor: 'green' as const };
  expect(applyDayPatch(entry, { feeling: '(^^)' }).feelingColor).toBe('green');
  expect(applyDayPatch(entry, { feeling: '(TT)' }).feelingColor).toBe('blue');
  expect(applyDayPatch(entry, { feeling: null }).feelingColor).toBeNull();
});

function emptyDay(): TodayEntrySnapshot {
  return {
    notionPageId: null,
    date: DATE,
    feeling: null,
    feelingColor: null,
    icon: null,
    diary: '',
    habits: {},
    taskIds: [],
    bodyMarkdown: '',
    coverUrl: null,
  };
}

describe('when the journal is on this device', () => {
  beforeEach(async () => {
    mockDevice = (await memoryDevice()).device;
    await saveJournalHome('device');
  });

  it('writes there and shows it, without touching Notion', async () => {
    const before = fixture.notion.requests.length;
    const post = { time: '10:00', feeling: null, text: 'a' };
    await deliverOperation(queryClient, { ...base, kind: 'post', date: DATE, post });
    await deliverOperation(queryClient, { ...base, attempts: 2, kind: 'post', date: DATE, post });
    await deliverOperation(queryClient, {
      ...base,
      kind: 'day',
      date: DATE,
      patch: { feeling: '(^^)', habits: { 運動: true } },
    });
    expect(cachedDay()).toMatchObject({ feeling: '(^^)', storedPosts: [{ id: 'op', text: 'a' }] });
    expect(cachedMonth()).toMatchObject([{ date: DATE, feeling: '(^^)', habits: { 運動: true } }]);
    expect(fixture.notion.requests).toHaveLength(before);
  });

  it("marks the week's texts as outdated, so the reflection counts new posts", async () => {
    // Read while the day only had a habit checked, before anything was written.
    const key = queryKeys.bodies('2026-06-08', [DATE]);
    queryClient.setQueryData(key, { [DATE]: '' });
    const post = { time: '10:00', feeling: null, text: 'a' };
    await deliverOperation(queryClient, { ...base, kind: 'post', date: DATE, post });
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it('saves a reflection there, replacing an older summary', async () => {
    const save = (summary: string): ReflectionOperation => ({
      ...base,
      kind: 'reflection',
      weekStart: '2026-06-08',
      weekEnd: '2026-06-14',
      fields: { good: '歩いた' },
      summary,
    });
    await deliverOperation(queryClient, save('1'));
    await deliverOperation(queryClient, save('2'));
    expect(queryClient.getQueryData(queryKeys.reflection('2026-06-08'))).toMatchObject({
      good: '歩いた',
      bodyMarkdown: '2',
    });
  });
});
