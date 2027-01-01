import { beforeEach, expect, it, jest } from '@jest/globals';

import { summarizeText } from '@/features/ai/generate';
import { DEFAULT_STYLE } from '@/features/ai/writing-style';

import { buildDayPrompt, dayInstructions, summarizeDay } from './summarize-day';

jest.mock('@/features/ai/generate', () => ({ summarizeText: jest.fn() }));

const ask = jest.mocked(summarizeText);

beforeEach(() => {
  ask.mockReset().mockResolvedValue('よい日');
});

it('sends the text alone when the day has no events', () => {
  expect(buildDayPrompt('散歩した')).toBe('散歩した');
  expect(buildDayPrompt('散歩した', ' \n')).toBe('散歩した');
});

it('keeps events apart from what the user wrote', () => {
  expect(buildDayPrompt('散歩した', '- 終日 休み\n')).toBe(
    '# 本文\n\n散歩した\n\n# その日の予定\n\n- 終日 休み',
  );
});

it('mentions the calendar only on a day that has events', async () => {
  await summarizeDay('散歩した', { calendarContext: ' \n' });
  await summarizeDay('散歩した', { calendarContext: '- 終日 休み' });
  const [without, withEvents] = ask.mock.calls.map(([instructions]) => instructions);
  expect(without).not.toMatch(/カレンダー|予定/);
  expect(withEvents.startsWith(without)).toBe(true);
  expect(withEvents).toMatch('## カレンダー');
});

it('leaves out post times, but not times the user wrote about', async () => {
  await summarizeDay('09:00 (^^) 散歩\n**21:30** 7:00に起きたい', { calendarContext: '- 10:00–11:00 歯医者' });
  expect(ask.mock.calls[0][1]).toBe(
    '# 本文\n\n(^^) 散歩\n7:00に起きたい\n\n# その日の予定\n\n- 10:00–11:00 歯医者',
  );
});

it('puts sentences that come apart back into one paragraph', async () => {
  ask.mockResolvedValue('散歩した。\n\n本を読んだ。');
  await expect(summarizeDay('x')).resolves.toBe('散歩した。本を読んだ。');
  await expect(summarizeDay('x', { instructions: '1行ずつ' })).resolves.toBe('散歩した。\n\n本を読んだ。');
});

it('gives the text as it is to instructions of the user', async () => {
  await summarizeDay('09:00 散歩', { instructions: '時刻つきで' });
  expect(ask).toHaveBeenCalledWith('時刻つきで', '09:00 散歩');
});

it('uses the instructions of the user in place of the standard ones', async () => {
  await summarizeDay('散歩した');
  await summarizeDay('散歩した', { instructions: null });
  await summarizeDay('散歩した', { instructions: '1文で' });
  expect(ask.mock.calls.map(([instructions]) => instructions)).toEqual([
    dayInstructions(DEFAULT_STYLE, false),
    dayInstructions(DEFAULT_STYLE, false),
    '1文で',
  ]);
});

it('writes in the style of the user', async () => {
  const usual = dayInstructions(DEFAULT_STYLE, true);
  expect(usual).toMatch('必ず2〜3文');
  expect(usual).not.toMatch(/です・ます|本人のルール/);

  const own = dayInstructions({ tone: 'polite', length: 'short', rules: ['「ぼく」と書く'] }, true);
  expect(own).toMatch('必ず1文');
  expect(own).not.toMatch('2〜3文');
  expect(own).toMatch('「です・ます」にそろえる');
  expect(own.endsWith('「ぼく」と書く')).toBe(true); // after the calendar, so nothing overrides it
});

it('keeps the lines of a list the user asked for', async () => {
  ask.mockResolvedValue('- 散歩した\n- 本を読んだ');
  const style = { ...DEFAULT_STYLE, rules: ['箇条書きで'] };
  await expect(summarizeDay('x', { style })).resolves.toBe('- 散歩した\n- 本を読んだ');
});
