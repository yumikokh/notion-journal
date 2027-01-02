import { describe, expect, it } from '@jest/globals';

import { emptyMonthEntry } from '@/features/notion/mapping';
import { BODIES, ENTRIES, HABITS, WEEK } from '@/testing/week-fixture';

import { buildWeekFacts } from './week-facts';
import { weekItems } from './week-items';

const week = {
  entries: ENTRIES,
  bodies: BODIES,
  items: weekItems(ENTRIES, BODIES),
  habits: HABITS,
  previous: [],
};

describe('buildWeekFacts', () => {
  it('lays out seven days, with or without an entry', () => {
    const { days } = buildWeekFacts(WEEK, week, '2026-06-12');
    expect(days.map(({ date }) => date.slice(-2))).toEqual(['08', '09', '10', '11', '12', '13', '14']);
    expect(days.map(({ feeling }) => feeling)).toEqual(['(- -)', '(^^)', '(TT)', null, '(^^)', null, null]);
    expect(days.map(({ ahead }) => ahead)).toEqual([false, false, false, false, false, true, true]);
  });

  it('counts habits, and last week only if there was one', () => {
    expect(buildWeekFacts(WEEK, week, WEEK.end).habits).toMatchObject([
      { name: '散歩', count: 3, before: null, done: [true, true, false, false, true, false, false] },
      { name: '自炊', count: 1, before: null },
    ]);
    const previous = [{ ...emptyMonthEntry('2026-06-02', '0'), habits: { walk: true } }];
    expect(buildWeekFacts(WEEK, { ...week, previous }, WEEK.end).habits).toMatchObject([
      { name: '散歩', before: 1 },
      { name: '自炊', before: 0 },
    ]);
  });

  it('captions a photo with the happiest words of its day', () => {
    expect(buildWeekFacts(WEEK, week, WEEK.end).photos).toEqual([
      {
        date: '2026-06-09',
        url: 'https://example.com/bread.jpg',
        caption: 'カレーパン、揚げたてだった。',
      },
    ]);
  });

  it('puts no hard words under a photo', () => {
    const entries = [{ ...ENTRIES[2], coverUrl: 'https://example.com/a.jpg' }];
    const items = weekItems(entries, BODIES);
    const { photos } = buildWeekFacts(WEEK, { ...week, entries, items }, WEEK.end);
    expect(photos).toMatchObject([{ caption: '' }]);
  });

  it('counts days and posts', () => {
    expect(buildWeekFacts(WEEK, week, WEEK.end)).toMatchObject({ recordedDays: 4, posts: 5 });
  });
});
