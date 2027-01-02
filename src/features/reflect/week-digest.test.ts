import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { generate } from '@/features/ai/generate';
import { DEFAULT_STYLE } from '@/features/ai/writing-style';
import { ANSWER, BODIES, ENTRIES } from '@/testing/week-fixture';

import {
  buildDigestPrompt,
  canDigest,
  digestInstructions,
  digestItems,
  digestWeek,
  isWorthDigesting,
  parseDigest,
} from './week-digest';
import { weekItems } from './week-items';

jest.mock('@/features/ai/generate', () => ({ generate: jest.fn() }));
const ask = jest.mocked(generate);

const items = weekItems(ENTRIES, BODIES);
const readable = digestItems(items);

beforeEach(() => {
  ask.mockReset();
});

it('is only for Claude, and only when there is enough to put together', () => {
  expect([canDigest('claude'), canDigest('device')]).toEqual([true, false]);
  expect(isWorthDigesting(items)).toBe(true);
  // Two, and a hard one that doesn't count.
  expect(isWorthDigesting(items.slice(1, 4))).toBe(false);
});

it('never sends what was written on a hard day', async () => {
  ask.mockResolvedValue(ANSWER);
  await digestWeek(items);
  expect(ask.mock.calls[0][1]).toBe(
    [
      '[1] 月 企画書、まだ終わらない。（つかれた）',
      '[2] 火 雨。傘を忘れた。',
      '[3] 火 カレーパン、揚げたてだった。歩きながら食べた。（うれしい）',
      '[4] 金 企画書が通った。（うれしい）',
    ].join('\n'),
  );
});

it('keeps an entry on one line', () => {
  const item = { date: '2026-06-08', feeling: null, text: '雨。\n\n傘を忘れた。' };
  expect(buildDigestPrompt([item])).toBe('[1] 月 雨。 傘を忘れた。');
});

it('writes the way the user wants', () => {
  expect(digestInstructions(DEFAULT_STYLE)).toContain('だ・である');
  const style = { tone: 'polite', length: 'long', rules: ['絵文字を使う'] } as const;
  const instructions = digestInstructions({ ...style, rules: [...style.rules] });
  expect(instructions).toContain('です・ます');
  expect(instructions).toContain('3〜4文');
  expect(instructions).toContain('- 絵文字を使う');
});

describe('parseDigest', () => {
  it('ties each topic to the entries it is about', () => {
    expect(parseDigest(ANSWER, readable)).toEqual({
      lead: '企画書が通った週。火曜はカレーパンを歩きながら食べた。',
      topics: [
        {
          title: '仕事',
          text: '月曜に終わらなかった企画書が、金曜に通った。',
          items: [
            { date: '2026-06-08', text: '企画書、まだ終わらない。' },
            { date: '2026-06-12', text: '企画書が通った。' },
          ],
        },
        {
          title: '食べたもの',
          text: '火曜に、揚げたてのカレーパン。',
          items: [{ date: '2026-06-09', text: 'カレーパン、揚げたてだった。歩きながら食べた。' }],
        },
      ],
    });
  });

  it('copes with other ways to cite, and with numbers left in the text', () => {
    const answer = '**【まとめ】**\n- 雨の週。[2]\n\n## 【くらし】[2, 2]\n傘を忘れた[2]。';
    expect(parseDigest(answer, readable)).toMatchObject({
      lead: '雨の週。',
      topics: [{ title: 'くらし', text: '傘を忘れた。', items: [{ text: '雨。傘を忘れた。' }] }],
    });
  });

  it('throws out a topic that is about nothing that was written', () => {
    const answer = '【まとめ】\n雨の週。\n【旅行】[9]\n京都へ。\n【夢】\n空を飛んだ。\n【くらし】[2]\n傘。';
    expect(parseDigest(answer, readable)?.topics.map(({ title }) => title)).toEqual(['くらし']);
  });

  it('has nothing to offer when it is not what was asked for', async () => {
    expect(parseDigest('お手伝いできません。', readable)).toBeNull();
    expect(parseDigest('【まとめ】\n雨の週。', readable)).toBeNull();
    ask.mockResolvedValue('お手伝いできません。');
    await expect(digestWeek(items)).rejects.toMatchObject({ code: 'failed' });
  });
});
