import { beforeEach, expect, it, jest } from '@jest/globals';

import { summarizeText } from '@/lib/on-device-ai';

import { DAY_SUMMARY_INSTRUCTIONS, buildDayPrompt, summarizeDay } from './summarize-day';

jest.mock('@/lib/on-device-ai', () => ({ summarizeText: jest.fn() }));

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

it('uses the instructions of the user in place of the standard ones', async () => {
  await summarizeDay('散歩した');
  await summarizeDay('散歩した', { instructions: null });
  await summarizeDay('散歩した', { instructions: '1文で' });
  expect(ask.mock.calls.map(([instructions]) => instructions)).toEqual([
    DAY_SUMMARY_INSTRUCTIONS,
    DAY_SUMMARY_INSTRUCTIONS,
    '1文で',
  ]);
});
