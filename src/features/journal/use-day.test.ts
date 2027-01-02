import { describe, expect, it, jest } from '@jest/globals';

import { emptyMonthEntry, emptySnapshot } from '@/features/notion/mapping';
import type { Operation } from '@/features/outbox/outbox';

import { fromMonth, mergeDay } from './use-day';
import { collectFeelingColors } from './use-feeling-colors';
import { mergeMonth } from './use-month-entries';

jest.mock('expo-secure-store', () => ({}));
jest.mock('@/features/outbox/instance', () => ({}));

const DATE = '2026-06-10';
const base = { createdAt: '', attempts: 0, error: null, rejected: false };
const post = (id: string, text: string, attempts = 0): Operation => ({
  ...base,
  id,
  attempts,
  kind: 'post',
  date: DATE,
  post: { time: '10:00', feeling: null, text },
});
const change = (id: string, patch: { diary?: string; habits?: Record<string, boolean> }): Operation => ({
  ...base,
  id,
  kind: 'day',
  date: DATE,
  patch,
});

describe('mergeDay', () => {
  const server = { ...emptySnapshot(DATE), diary: '前', bodyMarkdown: '**09:00** 朝\n## メモ' };

  it('shows unsent writes on top of what Notion has', () => {
    const day = mergeDay(DATE, server, [
      post('p1', '昼'),
      change('d1', { diary: '後' }),
      change('d2', { habits: { a: true } }),
      { ...post('p2', '別の日'), date: '2026-06-11' } as Operation,
    ]);
    expect(day.posts.map(({ text, pending }) => [text, pending?.id ?? null])).toEqual([
      ['朝', null],
      ['昼', 'p1'],
    ]);
    expect(day.entry).toMatchObject({ diary: '後', habits: { a: true } });
    expect(day.rest).toBe('## メモ');
  });

  it('does not show a post twice once Notion has it', () => {
    const arrived = { ...server, bodyMarkdown: '**10:00** 昼' };
    expect(mergeDay(DATE, arrived, [post('p1', '昼', 1)]).posts).toHaveLength(1);
    // Written twice on purpose: the second hasn't been sent, so it's its own post.
    expect(mergeDay(DATE, arrived, [post('p2', '昼', 0)]).posts).toHaveLength(2);
  });

  it('works before anything has loaded', () => {
    const day = mergeDay(DATE, undefined, [post('p1', '昼')]);
    expect(day.posts).toHaveLength(1);
    expect(day.entry.notionPageId).toBeNull();
  });
});

const entry = (date: string, extra = {}) => ({
  pageId: date,
  date,
  feeling: null,
  feelingColor: null,
  icon: null,
  habits: {},
  taskIds: [],
  diary: '',
  coverUrl: null,
  ...extra,
});

it('shows unsent changes on the calendar, on the right day', () => {
  const entries = [entry(DATE), entry('2026-06-11')];
  expect(mergeMonth(entries, [change('d1', { diary: '後' })]).map((e) => e.diary)).toEqual(['後', '']);
  expect(mergeMonth(entries, [post('p1', '昼')])).toBe(entries);
});

it('learns the colors the user gave the moods', () => {
  expect(
    collectFeelingColors([
      entry('1', { feeling: '(^^)', feelingColor: 'green' }),
      entry('2', { feeling: '元気', feelingColor: 'red' }),
      entry('3', { feeling: '(TT)' }),
    ]),
  ).toEqual({ '(^^)': 'green' });
});

describe('fromMonth', () => {
  const entry = { ...emptyMonthEntry(DATE, 'page-1'), diary: '散歩', habits: { a: true } };

  it('stands in for a day that has not been read yet', () => {
    const day = mergeDay(DATE, fromMonth({ ...entry, feeling: '(^^)' }), [post('p1', '昼')]);
    expect(day.entry).toMatchObject({
      notionPageId: 'page-1',
      feeling: '(^^)',
      diary: '散歩',
      habits: { a: true },
    });
    expect(day.posts.map(({ text }) => text)).toEqual(['昼']);
    expect(day.rest).toBe('');
  });

  it('leaves out a mood that is not one of the app', () => {
    expect(fromMonth({ ...entry, feeling: '最高' }).feeling).toBeNull();
  });
});
