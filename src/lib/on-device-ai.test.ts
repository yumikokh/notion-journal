import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  OnDeviceAiError,
  generate,
  getAiAvailability,
  splitInHalf,
  summarizeText,
} from './on-device-ai';

const mockGenerate = jest.fn<(instructions: string, prompt: string) => Promise<string>>();
const mockAvailability = jest.fn<() => string>();

jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({
    generate: (instructions: string, prompt: string) => mockGenerate(instructions, prompt),
    getAvailability: () => mockAvailability(),
  }),
}));

const tooLong = () => Object.assign(new Error('context window'), { code: 'tooLong' });

beforeEach(() => {
  mockGenerate.mockReset();
});

it('reports what the phone says', () => {
  mockAvailability.mockReturnValue('notEnabled');
  expect(getAiAvailability()).toBe('notEnabled');
});

describe('generate', () => {
  it('returns the answer without surrounding space', async () => {
    mockGenerate.mockResolvedValue(' よい日\n');
    await expect(generate('i', 'p')).resolves.toBe('よい日');
  });

  it('names the reasons the app knows and treats the rest as a failure', async () => {
    mockGenerate.mockRejectedValueOnce(tooLong());
    await expect(generate('i', 'p')).rejects.toMatchObject({ code: 'tooLong' });
    mockGenerate.mockRejectedValueOnce(Object.assign(new Error('?'), { code: 'ERR_OTHER' }));
    await expect(generate('i', 'p')).rejects.toMatchObject({ code: 'failed' });
    mockGenerate.mockResolvedValueOnce('  ');
    await expect(generate('i', 'p')).rejects.toBeInstanceOf(OnDeviceAiError);
  });
});

describe('splitInHalf', () => {
  it('cuts at the line break nearest the middle', () => {
    const lines = ['a'.repeat(90), 'b'.repeat(90), 'c'.repeat(90), 'd'.repeat(90)];
    expect(splitInHalf(lines.join('\n'))).toEqual([
      lines.slice(0, 2).join('\n'),
      lines.slice(2).join('\n'),
    ]);
  });

  it('cuts anywhere when there is no break, and leaves short text whole', () => {
    expect(splitInHalf('a'.repeat(300))).toEqual(['a'.repeat(150), 'a'.repeat(150)]);
    expect(splitInHalf('短い\n文')).toBeNull();
  });
});

describe('summarizeText', () => {
  const long = `${'前'.repeat(200)}\n${'後'.repeat(200)}`;
  const limitedTo = (limit: number, answer: (prompt: string) => string) =>
    mockGenerate.mockImplementation(async (_instructions, prompt) => {
      if (prompt.length > limit) throw tooLong();
      return answer(prompt);
    });

  it('summarizes the halves together when the whole does not fit', async () => {
    limitedTo(250, (prompt) => `[${prompt[0]}]`);
    await summarizeText('i', long);
    expect(mockGenerate.mock.calls.map(([, prompt]) => prompt)).toEqual([
      long,
      '前'.repeat(200),
      '後'.repeat(200),
      '[前]\n[後]',
    ]);
  });

  it('gives up when the summaries are no shorter', async () => {
    limitedTo(250, (prompt) => prompt);
    await expect(summarizeText('i', long)).rejects.toMatchObject({ code: 'tooLong' });
    expect(mockGenerate).toHaveBeenCalledTimes(3);
  });

  it('does not retry for any other reason', async () => {
    mockGenerate.mockRejectedValue(Object.assign(new Error('no'), { code: 'refused' }));
    await expect(summarizeText('i', long)).rejects.toMatchObject({ code: 'refused' });
    expect(mockGenerate).toHaveBeenCalledTimes(1);
  });
});
