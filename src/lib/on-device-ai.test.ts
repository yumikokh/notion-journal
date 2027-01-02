import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { AiError } from './ai-error';
import { askDevice, getDeviceAiAvailability } from './on-device-ai';

const mockGenerate = jest.fn<(instructions: string, prompt: string) => Promise<string>>();
const mockAvailability = jest.fn<() => string>();

jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({
    generate: (instructions: string, prompt: string) => mockGenerate(instructions, prompt),
    getAvailability: () => mockAvailability(),
  }),
}));

beforeEach(() => {
  mockGenerate.mockReset();
});

it('reports what the phone says', () => {
  mockAvailability.mockReturnValue('notEnabled');
  expect(getDeviceAiAvailability()).toBe('notEnabled');
});

describe('askDevice', () => {
  const fail = (code: string) => Object.assign(new Error('?'), { code });

  it('returns the answer without surrounding space', async () => {
    mockGenerate.mockResolvedValue(' よい日\n');
    await expect(askDevice('i', 'p')).resolves.toBe('よい日');
  });

  it('names the reasons the app knows and treats the rest as a failure', async () => {
    mockGenerate.mockRejectedValueOnce(fail('tooLong'));
    await expect(askDevice('i', 'p')).rejects.toMatchObject({ provider: 'device', code: 'tooLong' });
    mockGenerate.mockRejectedValueOnce(fail('ERR_OTHER'));
    await expect(askDevice('i', 'p')).rejects.toMatchObject({ code: 'failed' });
    mockGenerate.mockResolvedValueOnce('  ');
    await expect(askDevice('i', 'p')).rejects.toBeInstanceOf(AiError);
  });
});
