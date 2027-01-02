import { describe, expect, it } from '@jest/globals';

import type { Operation } from '@/features/outbox/outbox';
import type { JournalText } from '@/features/storage/journal-store';

import { excerpt, findTexts, searchTerms, searchableTexts, spellings } from './find';

const day = (date: string, text: string): JournalText => ({ kind: 'day', date, feeling: null, text });
const base = { id: 'op', createdAt: '', attempts: 0, error: null, rejected: false };

/** Dates found for a query, in the order they are shown. */
function find(texts: JournalText[], query: string, operations: Operation[] = []): string[] {
  return findTexts(searchableTexts(texts, operations), searchTerms(query)).map(({ date }) => date);
}
/** The excerpt with its hits in brackets. */
const marked = (text: string, query: string) =>
  excerpt(text, searchTerms(query))
    .map((part) => (part.hit ? `[${part.text}]` : part.text))
    .join('');

describe('finding', () => {
  it('finds words anywhere, newest first', () => {
    const texts = [day('2024-01-05', '京都へ行った'), day('2026-03-01', 'また京都'), day('2025-01-01', '大阪')];
    expect(find(texts, '京都')).toEqual(['2026-03-01', '2024-01-05']);
    expect(find(texts, '都')).toEqual(['2026-03-01', '2024-01-05']);
    expect(find(texts, '名古屋')).toEqual([]);
  });

  it('wants all the words, in any order', () => {
    const texts = [day('2026-01-01', '母と京都'), day('2026-01-02', '京都'), day('2026-01-03', '母')];
    expect(find(texts, '京都　母')).toEqual(['2026-01-01']);
  });

  it('finds nothing for an empty query', () => {
    expect(find([day('2026-01-01', 'a')], ' 　')).toEqual([]);
  });

  it.each([
    ['カフェ', 'かふぇ'],
    ['ｶﾌｪ', 'カフェ'],
    ['がっこう', 'ガッコウ'],
    ['ｶﾞｯｺｳ', 'がっこう'],
    ['ＮＯＴＩＯＮ', 'notion'],
    ['か\u3099', 'が'],
  ])('takes %s and %s for the same', (text, query) => {
    expect(find([day('2026-01-01', text)], query)).toHaveLength(1);
  });

  it('tells plain and voiced sounds apart', () => {
    expect(find([day('2026-01-01', 'かき')], 'がき')).toEqual([]);
  });

  it('treats a query as text, not as a pattern', () => {
    expect(find([day('2026-01-01', '(^^) 100%')], '(^^)')).toHaveLength(1);
    expect(find([day('2026-01-01', 'abc')], '.*')).toEqual([]);
  });
});

describe('unsent writes', () => {
  it('can be found too, also on a day that has nothing else', () => {
    const operations: Operation[] = [
      { ...base, kind: 'post', date: '2026-01-01', post: { time: '10:00', feeling: null, text: '雪' } },
      { ...base, kind: 'post', date: '2026-01-02', post: { time: '10:00', feeling: null, text: '雪' } },
      { ...base, kind: 'day', date: '2026-01-02', patch: { diary: '寒い', feeling: '(TT)' } },
      {
        ...base,
        kind: 'reflection',
        weekStart: '2025-12-29',
        weekEnd: '2026-01-04',
        fields: { good: '雪を見た' },
        summary: '',
      },
    ];
    const texts = searchableTexts([day('2026-01-01', '朝')], operations);
    expect(findTexts(texts, ['雪']).map(({ kind, date }) => `${kind} ${date}`)).toEqual([
      'day 2026-01-02',
      'day 2026-01-01',
      'week 2025-12-29',
    ]);
    expect(texts[0]).toMatchObject({ feeling: '(TT)', text: '寒い 雪' });
    expect(texts[1].text).toBe('雪 朝');
  });
});

describe('excerpt', () => {
  it('marks every word found', () => {
    expect(marked('母と京都、母と大阪', '母 京都')).toBe('[母]と[京都]、[母]と大阪');
  });

  it('shows what is around the first hit', () => {
    const text = `${'あ'.repeat(100)}京都${'い'.repeat(100)}`;
    expect(marked(text, '京都')).toBe(`…${'あ'.repeat(20)}[京都]${'い'.repeat(68)}…`);
  });

  it('marks the right characters where folding changes the length', () => {
    expect(marked('①㍿ｶﾞｯｺｳへ', 'がっこう')).toBe('①㍿[ｶﾞｯｺｳ]へ');
    expect(marked('👩🏽‍💻か\u3099くせい', 'がく')).toBe('👩🏽‍💻[か\u3099く]せい');
  });
});

describe('spellings', () => {
  it('cover both kana, both widths and the usual capitals', () => {
    expect(spellings('カフェめぐり')).toEqual(
      expect.arrayContaining(['カフェめぐり', 'かふぇめぐり', 'カフェメグリ']),
    );
    expect(spellings('ｎｏｔｉｏｎ')).toEqual(
      expect.arrayContaining(['ｎｏｔｉｏｎ', 'notion', 'NOTION', 'Notion']),
    );
    expect(spellings('京都')).toEqual(['京都']);
  });
});
