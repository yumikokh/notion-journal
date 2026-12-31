import { expect, it } from '@jest/globals';

import { dueDates, nextDueAt } from './due-days';

const at = (day: number, hours: number, minutes = 0) => new Date(2026, 5, day, hours, minutes);
const settings = (time: string, since: string | null = '2026-06-08') => ({
  enabled: true,
  time,
  since,
});

it('is about the same day in the evening and the day before in the morning', () => {
  expect(dueDates(settings('23:00'), at(10, 22, 59))).toEqual(['2026-06-09', '2026-06-08']);
  expect(dueDates(settings('23:00'), at(10, 23))).toEqual([
    '2026-06-10',
    '2026-06-09',
    '2026-06-08',
  ]);
  expect(dueDates(settings('00:30'), at(10, 0, 29))).toEqual(['2026-06-08']);
  expect(dueDates(settings('00:30'), at(10, 0, 30))).toEqual(['2026-06-09', '2026-06-08']);
});

it('leaves days from before it was turned on alone, and gives up on old ones', () => {
  expect(dueDates(settings('23:00', '2026-06-10'), at(10, 12))).toEqual([]);
  expect(dueDates(settings('23:00', null), at(10, 23))).toEqual([]);
  expect(dueDates(settings('23:00', '2026-05-01'), at(10, 23))).toHaveLength(7);
});

it('knows when to run next', () => {
  expect(nextDueAt('23:00', at(10, 22, 59))).toEqual(at(10, 23));
  expect(nextDueAt('23:00', at(10, 23))).toEqual(at(11, 23));
  expect(nextDueAt('00:30', at(10, 0, 10))).toEqual(at(10, 0, 30));
  expect(nextDueAt('00:30', at(10, 9))).toEqual(at(11, 0, 30));
});
