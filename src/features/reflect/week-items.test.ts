import { describe, expect, it } from '@jest/globals';

import { emptyMonthEntry } from '@/features/notion/mapping';
import { BODIES, ENTRIES } from '@/testing/week-fixture';

import { dayFeeling, isHard, weekItems } from './week-items';

const MONDAY = '2026-06-08';
const of = (body: string, more = {}) =>
  weekItems([{ ...emptyMonthEntry(MONDAY, '1'), ...more }], { [MONDAY]: body });

describe('weekItems', () => {
  it('takes every post with its day and mood, in the order they were written', () => {
    expect(weekItems(ENTRIES, BODIES)).toEqual([
      { date: '2026-06-08', feeling: '(- -)', text: '企画書、まだ終わらない。' },
      { date: '2026-06-09', feeling: null, text: '雨。傘を忘れた。' },
      {
        date: '2026-06-09',
        feeling: '(^^)',
        text: 'カレーパン、揚げたてだった。歩きながら食べた。',
      },
      { date: '2026-06-10', feeling: '(TT)', text: '会議が長引いた。' },
      { date: '2026-06-12', feeling: '(^^)', text: '企画書が通った。' },
    ]);
  });

  it('works for a journal that is just text on a page', () => {
    expect(of('## 日記\n川沿いを**歩いた**。')).toEqual([
      { date: MONDAY, feeling: null, text: '日記\n川沿いを歩いた。' },
    ]);
  });

  it('gives posts without moods the mood of the day', () => {
    expect(of('**09:00** 休んだ。', { feeling: '(TT)' })).toMatchObject([{ feeling: '(TT)' }]);
    // The day's mood is that of the other post.
    expect(of('**09:00** 雨。\n**10:00** (TT)', { feeling: '(TT)' })).toMatchObject([
      { text: '雨。', feeling: null },
    ]);
  });

  it('falls back on the summary of a day with nothing else', () => {
    expect(of('', { diary: '静かな日。' })).toMatchObject([{ text: '静かな日。' }]);
    expect(of('**09:00** 雨。', { diary: '静かな日。' })).toMatchObject([{ text: '雨。' }]);
    expect(of('')).toEqual([]);
  });
});

it('tells the hard ones from the rest', () => {
  expect(ENTRIES.map(isHardOf)).toEqual([false, false, true, false]);
  expect(isHard({ feeling: '(`A´)' })).toBe(true);
  expect(isHard({ feeling: null })).toBe(false);
});

const isHardOf = (entry: (typeof ENTRIES)[number]) => isHard({ feeling: dayFeeling(entry) });

it('knows the mood of a day from its posts when it has none of its own', () => {
  const entry = emptyMonthEntry(MONDAY, '1');
  expect(dayFeeling(entry, '**09:00** (TT) 雨\n**10:00** (^^) 虹\n**11:00** 昼')).toBe('(^^)');
  expect(dayFeeling(entry)).toBeNull();
});
