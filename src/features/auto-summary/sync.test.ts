import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { aiProvider, switchToClaude } from '@/features/ai/provider';
import { resetWritingStyleCache, saveWritingStyle } from '@/features/ai/writing-style';
import { fetchDay, forgetKnownPages } from '@/features/notion/journal-api';
import { pageToSnapshot } from '@/features/notion/mapping';
import { resetNotionMappingCache, saveNotionMapping } from '@/features/notion/mapping-config';
import { connectWithToken } from '@/features/notion/session';
import { resetCredentialsCache } from '@/features/notion/token-store';
import { outbox } from '@/features/outbox/instance';
import type { DeviceStore } from '@/features/storage/device-store';
import { resetJournalHomeCache, saveJournalHome } from '@/features/storage/home';
import { queryClient } from '@/lib/query-client';
import type { CalendarEvent } from '@/lib/supabase';
import { journalFixture, onDate } from '@/testing/journal-fixture';
import { memoryDevice } from '@/testing/memory-device';

import { lastSummary, loadSummaryLog } from './log';
import { summaryProblem } from './problem';
import { changeAutoSummary, retryWithNewAi, syncAutoSummary } from './sync';

const mockGenerate = jest.fn<(instructions: string, prompt: string) => Promise<string>>();
const mockSchedule = jest.fn<(at: number, needsNetwork: boolean) => Promise<boolean>>();
const mockCancel = jest.fn<() => Promise<void>>();
let mockAvailability: string;
jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'OnDeviceAi'
      ? {
          getAvailability: () => mockAvailability,
          generate: (instructions: string, prompt: string) => mockGenerate(instructions, prompt),
        }
      : {
          schedule: (at: number, needsNetwork: boolean) => mockSchedule(at, needsNetwork),
          cancel: () => mockCancel(),
        },
}));

const mockEvents = jest.fn<() => Promise<CalendarEvent[]>>();
jest.mock('@/features/calendar/use-day-events', () => ({ readDayEvents: () => mockEvents() }));

let mockDevice: DeviceStore;
jest.mock('@/features/storage/device-db', () => ({
  openDeviceStore: async () => mockDevice,
  // The search has no part in this, and nothing here may depend on it.
  openTextIndex: () => Promise.reject(new Error('no search')),
}));
const mockReschedule = jest.fn<() => Promise<void>>();
jest.mock('@/features/notifications/reschedule-from-cache', () => ({
  rescheduleFromCache: () => mockReschedule(),
}));
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${mockIds++}` }));
const mockKeychain = new Map<string, string>();
let mockLocked = false;
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => {
    if (mockLocked) throw new Error('User interaction is not allowed.');
    return mockKeychain.get(key) ?? null;
  },
  setItemAsync: async (key: string, value: string) => void mockKeychain.set(key, value),
  deleteItemAsync: async (key: string) => void mockKeychain.delete(key),
}));

const TODAY = '2026-06-10';
const at = (day: number, hours: number, minutes = 0) => new Date(2026, 5, day, hours, minutes);

const write = (text: string, date = TODAY) =>
  outbox.addPost(date, { time: '10:00', feeling: null, text });
const diaryOf = async (date = TODAY) => (await mockDevice.readDay(date)).diary;
const scheduledFor = () => new Date(mockSchedule.mock.lastCall![0]);

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
  jest.setSystemTime(at(10, 12));
  await AsyncStorage.clear();
  resetJournalHomeCache();
  aiProvider.reset();
  resetWritingStyleCache();
  summaryProblem.reset();
  await saveJournalHome('device');
  mockDevice = (await memoryDevice()).device;
  mockAvailability = 'available';
  mockGenerate.mockReset().mockImplementation(async (_, prompt) => `まとめ: ${prompt}`);
  mockSchedule.mockReset().mockResolvedValue(true);
  mockCancel.mockReset().mockResolvedValue();
  mockEvents.mockReset().mockResolvedValue([]);
  mockReschedule.mockReset().mockResolvedValue();
  mockKeychain.clear();
  mockLocked = false;
  resetCredentialsCache();
  queryClient.clear();
});

afterEach(async () => {
  await changeAutoSummary({ enabled: false });
  jest.useRealTimers();
});

it('does nothing until it is turned on', async () => {
  await write('散歩した');
  jest.setSystemTime(at(10, 23, 30));
  await syncAutoSummary();
  expect(await diaryOf()).toBe('');
  expect(mockSchedule).not.toHaveBeenCalled();
});

describe('turned on for 23:00', () => {
  beforeEach(async () => {
    await changeAutoSummary({ enabled: true, time: '23:00' });
  });

  it('asks iOS for the set time, and takes it back when turned off', async () => {
    expect(scheduledFor()).toEqual(at(10, 23));
    expect(mockSchedule.mock.lastCall![1]).toBe(false); // nothing to reach on this device
    mockCancel.mockClear();
    await changeAutoSummary({ enabled: false });
    expect(mockCancel).toHaveBeenCalled();
  });

  it('tells when iOS will not run the app in the background', async () => {
    mockSchedule.mockResolvedValue(false);
    expect(await changeAutoSummary({ time: '22:00' })).toBe(false);
  });

  it('writes the summary once the time has come, and arranges for the next day', async () => {
    await write('散歩した');
    await syncAutoSummary();
    expect(await diaryOf()).toBe('');

    jest.setSystemTime(at(10, 23, 5));
    await syncAutoSummary();
    expect(await diaryOf()).toBe('まとめ: 散歩した');
    expect(scheduledFor()).toEqual(at(11, 23));
    expect(lastSummary(await loadSummaryLog())).toMatchObject({ date: TODAY });
  });

  it('writes in the style chosen in Settings', async () => {
    await saveWritingStyle({ tone: 'polite', length: 'short', rules: [] });
    await write('散歩した');
    jest.setSystemTime(at(10, 23, 5));
    await syncAutoSummary();
    expect(mockGenerate.mock.calls[0][0]).toMatch('必ず1文');
    expect(mockGenerate.mock.calls[0][0]).toMatch('「です・ます」にそろえる');
  });

  it('runs by itself when the time comes while the app is open', async () => {
    await write('散歩した');
    await jest.advanceTimersByTimeAsync(11 * 60 * 60_000);
    await syncAutoSummary(); // joins the run that is under way
    expect(await diaryOf()).toBe('まとめ: 散歩した');
    expect(mockGenerate).toHaveBeenCalledTimes(1);
  });

  it('makes up for missed days, but not for those before it was turned on', async () => {
    await write('前の日', '2026-06-09');
    await write('散歩した');
    await write('買い物した', '2026-06-11');
    jest.setSystemTime(at(12, 9));
    await syncAutoSummary();
    expect(await diaryOf('2026-06-09')).toBe('');
    expect(await diaryOf()).toBe('まとめ: 散歩した');
    expect(await diaryOf('2026-06-11')).toBe('まとめ: 買い物した');
  });

  it('includes what was written later that night, then leaves the day alone', async () => {
    await write('散歩した');
    jest.setSystemTime(at(10, 23, 5));
    await syncAutoSummary();
    await syncAutoSummary();
    expect(mockGenerate).toHaveBeenCalledTimes(1);

    await write('寝る前に本を読んだ');
    jest.setSystemTime(at(11, 7));
    await syncAutoSummary();
    expect(await diaryOf()).toBe('まとめ: 散歩した寝る前に本を読んだ');

    await write('あとから足した');
    await syncAutoSummary();
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });

  it.each(['自分で書いた', ''])('never replaces the user’s own diary (%p)', async (own) => {
    await write('散歩した');
    jest.setSystemTime(at(10, 23, 5));
    await syncAutoSummary();
    await outbox.patchDay(TODAY, { diary: own });
    await write('寝る前に本を読んだ');
    jest.setSystemTime(at(11, 7));
    await syncAutoSummary();
    expect(await diaryOf()).toBe(own);
  });

  it('keeps a diary that was written while the summary was in the making', async () => {
    await write('散歩した');
    mockGenerate.mockImplementation(async () => {
      await outbox.patchDay(TODAY, { diary: '自分で書いた' });
      return 'まとめ';
    });
    jest.setSystemTime(at(10, 23, 5));
    await syncAutoSummary();
    expect(await diaryOf()).toBe('自分で書いた');
  });

  it('skips days without any text', async () => {
    jest.setSystemTime(at(10, 23, 5));
    await syncAutoSummary();
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(scheduledFor()).toEqual(at(11, 23));
  });

  it('tries again soon when the model is busy', async () => {
    await write('散歩した');
    mockGenerate.mockRejectedValueOnce(Object.assign(new Error('rate limit'), { code: 'busy' }));
    jest.setSystemTime(at(10, 23, 5));
    await syncAutoSummary();
    expect(await diaryOf()).toBe('');
    expect(scheduledFor()).toEqual(at(10, 23, 20));

    await syncAutoSummary();
    expect(await diaryOf()).toBe('まとめ: 散歩した');
  });

  it('does not ask again about a day the model refuses', async () => {
    await write('散歩した');
    mockGenerate.mockRejectedValue(Object.assign(new Error('no'), { code: 'refused' }));
    jest.setSystemTime(at(10, 23, 5));
    await syncAutoSummary();
    await syncAutoSummary();
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(scheduledFor()).toEqual(at(11, 23));
  });

  it('adds the calendar later when it could not be read at first', async () => {
    await write('散歩した');
    mockEvents.mockRejectedValueOnce(new Error('locked'));
    jest.setSystemTime(at(11, 2));
    await syncAutoSummary();
    expect(await diaryOf()).toBe('まとめ: 散歩した');

    mockEvents.mockResolvedValue([
      { start: TODAY, end: TODAY, summary: '花火大会', calendarId: 'c' },
    ]);
    jest.setSystemTime(at(11, 7));
    await syncAutoSummary();
    expect(await diaryOf()).toContain('花火大会');

    await syncAutoSummary();
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });

  it('waits when Apple Intelligence is off', async () => {
    await write('散歩した');
    mockAvailability = 'notEnabled';
    jest.setSystemTime(at(10, 23, 5));
    await syncAutoSummary();
    expect(await diaryOf()).toBe('');

    mockAvailability = 'available';
    await syncAutoSummary();
    expect(await diaryOf()).toBe('まとめ: 散歩した');
  });
});

describe('with Claude', () => {
  const send = jest.fn<(url: string) => Promise<Response>>();
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const answer = (stop_reason: string) =>
    reply(200, { stop_reason, content: [{ type: 'text', text: 'Claudeのまとめ' }] });

  beforeEach(async () => {
    send.mockReset().mockImplementation(async () => answer('end_turn'));
    globalThis.fetch = send as unknown as typeof fetch;
    mockAvailability = 'unsupported'; // works on a phone without an AI of its own
    await switchToClaude('sk-ant-test');
    send.mockClear();
    await changeAutoSummary({ enabled: true, time: '23:00' });
    await write('散歩した');
    jest.setSystemTime(at(10, 23, 5));
  });

  it('writes the summary, and asks for a connection', async () => {
    await syncAutoSummary();
    expect(await diaryOf()).toBe('Claudeのまとめ');
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(mockSchedule.mock.lastCall![1]).toBe(true);
  });

  it('leaves word when the user has to do something, until it works again', async () => {
    send.mockImplementation(async () => reply(402, {}));
    await syncAutoSummary();
    expect(await summaryProblem.load()).toMatch('残高');
    expect(scheduledFor()).toEqual(at(10, 23, 20));

    send.mockRejectedValueOnce(new TypeError('offline'));
    await syncAutoSummary();
    expect(await summaryProblem.load()).toMatch('残高'); // still the reason

    send.mockImplementation(async () => answer('end_turn'));
    await syncAutoSummary();
    expect(await summaryProblem.load()).toBeNull();
    expect(await diaryOf()).toBe('Claudeのまとめ');
  });

  it('says nothing about problems that pass', async () => {
    send.mockRejectedValue(new TypeError('offline'));
    await syncAutoSummary();
    expect(await summaryProblem.load()).toBeNull();
    expect(scheduledFor()).toEqual(at(10, 23, 20));
  });

  it('does not pay twice for an answer it cannot use', async () => {
    send.mockImplementation(async () => answer('max_tokens'));
    await syncAutoSummary();
    await syncAutoSummary();
    expect(send).toHaveBeenCalledTimes(1);
    expect(await diaryOf()).toBe('');
  });

  it('tries again right after the user chose another AI or key', async () => {
    send.mockImplementation(async () => reply(401, {}));
    await syncAutoSummary();
    expect(await summaryProblem.load()).toMatch('APIキー');
    send.mockImplementation(async () => answer('end_turn'));
    await switchToClaude('sk-ant-new');
    await retryWithNewAi();
    expect(await diaryOf()).toBe('Claudeのまとめ');
    expect(await summaryProblem.load()).toBeNull();
  });
});

describe('with the journal in Notion', () => {
  let fixture: ReturnType<typeof journalFixture>;
  const diaryInNotion = async () => {
    const day = await fetchDay(fixture.client, fixture.daily, TODAY);
    return day && pageToSnapshot(day.page, day.bodyMarkdown, TODAY, fixture.daily).diary;
  };

  beforeEach(async () => {
    resetNotionMappingCache();
    forgetKnownPages();
    fixture = journalFixture();
    globalThis.fetch = fixture.notion.fetch;
    await saveJournalHome('notion');
    await connectWithToken('secret-ok');
    await saveNotionMapping({ daily: fixture.daily, reflection: null });
    fixture.notion.addPage(
      fixture.daily.dataSourceId,
      { Date: onDate(TODAY) },
      { body: ['散歩した'] },
    );
    await changeAutoSummary({ enabled: true, time: '23:00' });
    jest.setSystemTime(at(10, 23, 5));
  });

  it('writes the summary to the diary there, and asks for a connection', async () => {
    await syncAutoSummary();
    expect(await diaryInNotion()).toBe('まとめ: 散歩した');
    expect(mockSchedule.mock.lastCall![1]).toBe(true);
  });

  it('leaves reminders alone when it runs without the app’s data loaded', async () => {
    await syncAutoSummary();
    expect(mockReschedule).not.toHaveBeenCalled();
  });

  it('waits while the Keychain is locked, without giving up on unsent posts', async () => {
    globalThis.fetch = async () => Promise.reject(new TypeError('offline'));
    await write('あとで届く');
    await outbox.flush();
    globalThis.fetch = fixture.notion.fetch;

    resetCredentialsCache();
    mockLocked = true;
    await syncAutoSummary();
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(outbox.getState().operations).toMatchObject([{ rejected: false }]);
    expect(scheduledFor()).toEqual(at(10, 23, 20));

    mockLocked = false;
    await outbox.flush({ retryAll: true });
    await syncAutoSummary();
    expect(await diaryInNotion()).toMatch('あとで届く');
    expect(outbox.getState().operations).toEqual([]);
  });
});
