import { emptyMonthEntry } from '@/features/notion/mapping';
import type { MonthEntry } from '@/features/notion/types';

/** A made-up week, 2026-06-08 (Monday) to 06-14, with something of everything. */
export const WEEK = { start: '2026-06-08', end: '2026-06-14' };

const day = (date: string, more: Partial<MonthEntry> = {}): MonthEntry => ({
  ...emptyMonthEntry(date, `page-${date}`),
  ...more,
});

export const HABITS = [
  { key: 'walk', name: '散歩' },
  { key: 'cook', name: '自炊' },
];

export const ENTRIES: MonthEntry[] = [
  day('2026-06-08', { feeling: '(- -)', habits: { walk: true } }),
  day('2026-06-09', {
    feeling: '(^^)',
    coverUrl: 'https://example.com/bread.jpg',
    habits: { walk: true, cook: true },
  }),
  day('2026-06-10', { feeling: '(TT)' }),
  day('2026-06-12', { feeling: '(^^)', diary: '企画書が通った日。', habits: { walk: true } }),
];

export const BODIES: Record<string, string> = {
  '2026-06-08': '**09:00** (- -) 企画書、まだ終わらない。',
  '2026-06-09': '**08:30** 雨。傘を忘れた。\n**12:00** (^^) カレーパン、揚げたてだった。歩きながら食べた。',
  '2026-06-10': '**21:00** (TT) 会議が長引いた。',
  '2026-06-12': '**18:00** (^^) 企画書が通った。',
};

/** What Claude answers for it. */
export const ANSWER = `【まとめ】
企画書が通った週。火曜はカレーパンを歩きながら食べた。

【仕事】[1][4]
月曜に終わらなかった企画書が、金曜に通った。
【食べたもの】[3]
火曜に、揚げたてのカレーパン。`;
