import { expect, it } from '@jest/globals';

import type { DayPost } from '@/features/journal/use-day';

import { buildTimeline } from './timeline';

const post = (time: string): DayPost => ({ id: time, time, feeling: null, text: '', pending: null });
/** No zone, so the event is on this machine's clock like the posts are. */
const event = (start: string, summary: string) => ({
  start,
  end: start,
  summary,
  calendarId: 'primary',
});
const labels = (...args: Parameters<typeof buildTimeline>) =>
  buildTimeline(...args).map((item) => (item.kind === 'post' ? item.post.time : item.title));

it('puts events between the posts they happened between', () => {
  const events = [
    event('2026-06-10T15:00:00', '打ち合わせ'),
    event('2026-06-10', '祝日'),
    event('2026-06-10T09:30:00', '朝会'),
  ];
  expect(labels([post('09:00'), post('10:00'), post('16:00')], events)).toEqual([
    '祝日',
    '09:00',
    '朝会',
    '10:00',
    '打ち合わせ',
    '16:00',
  ]);
});

it('keeps posts in the order they were written, even when the clock disagrees', () => {
  expect(labels([post('23:50'), post('00:10')], [event('2026-06-10T12:00:00', '昼')])).toEqual([
    '昼',
    '23:50',
    '00:10',
  ]);
});

it('shows the whole day before anything added afterwards', () => {
  expect(labels([post('09:00'), post('追記')], [event('2026-06-10T20:00:00', '夕食')])).toEqual([
    '09:00',
    '夕食',
    '追記',
  ]);
});

it('names all-day and untitled events', () => {
  const [item] = buildTimeline([], [event('2026-06-10', ' ')]);
  expect(item).toMatchObject({ time: '終日', title: '(無題)' });
});
