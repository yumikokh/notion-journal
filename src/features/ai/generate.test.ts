import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { AiError } from '@/lib/ai-error';
import { askDevice, getDeviceAiAvailability } from '@/lib/on-device-ai';

import { askClaude, checkClaudeKey } from './claude-client';
import {
  generate,
  loadAiAvailability,
  loadStyleForAi,
  splitInHalf,
  summarizeText,
} from './generate';
import { withoutFiles } from './without-files';
import { aiProvider, forgetClaudeKey, switchToClaude, switchToDevice } from './provider';
import { resetWritingStyleCache, saveWritingStyle } from './writing-style';

jest.mock('@/lib/on-device-ai', () => ({
  askDevice: jest.fn(),
  getDeviceAiAvailability: jest.fn(),
}));
jest.mock('./claude-client', () => ({ askClaude: jest.fn(), checkClaudeKey: jest.fn() }));
const mockKeychain = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockKeychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockKeychain.set(key, value),
  deleteItemAsync: async (key: string) => void mockKeychain.delete(key),
}));

const device = jest.mocked(askDevice);
const claude = jest.mocked(askClaude);
const check = jest.mocked(checkClaudeKey);
const KEY = 'sk-ant-test';

beforeEach(async () => {
  await AsyncStorage.clear();
  aiProvider.reset();
  resetWritingStyleCache();
  mockKeychain.clear();
  device.mockReset().mockResolvedValue('iPhoneから');
  claude.mockReset().mockResolvedValue('Claudeから');
  check.mockReset().mockResolvedValue();
  jest.mocked(getDeviceAiAvailability).mockReset().mockReturnValue('unsupported');
});

describe('which AI is asked', () => {
  it('stays on the phone unless the user switched', async () => {
    mockKeychain.set('nikki.claude_api_key', KEY); // left over from an earlier install
    await expect(generate('i', 'p')).resolves.toBe('iPhoneから');
    expect(claude).not.toHaveBeenCalled();
    await expect(loadAiAvailability()).resolves.toBe('unsupported');
  });

  it('asks Claude with the user’s key after they switched', async () => {
    await switchToClaude(` ${KEY}\n`);
    await expect(generate('i', 'p')).resolves.toBe('Claudeから');
    expect(claude).toHaveBeenCalledWith(KEY, 'i', 'p');
    expect(device).not.toHaveBeenCalled();
    await expect(loadAiAvailability()).resolves.toBe('available');
  });

  it('leaves out of the style what the phone cannot follow, until Claude writes', async () => {
    await saveWritingStyle({ tone: 'polite', length: 'long', rules: ['「ぼく」と書く'] });
    const forPhone = { tone: 'polite', length: null, rules: [] };
    await expect(loadStyleForAi()).resolves.toEqual(forPhone);
    await switchToClaude(KEY);
    await expect(loadStyleForAi()).resolves.toMatchObject({ length: 'long', rules: ['「ぼく」と書く'] });
    await switchToDevice();
    await expect(loadStyleForAi()).resolves.toEqual(forPhone);
  });

  it('changes nothing when the key does not work', async () => {
    check.mockRejectedValueOnce(new AiError('claude', 'badKey', ''));
    await expect(switchToClaude(KEY)).rejects.toMatchObject({ code: 'badKey' });
    expect(mockKeychain.size).toBe(0);
    await expect(aiProvider.load()).resolves.toBe('device');
  });

  it('comes back to Claude with the saved key, until it is forgotten', async () => {
    await switchToClaude(KEY);
    await switchToDevice();
    await expect(generate('i', 'p')).resolves.toBe('iPhoneから');
    await switchToClaude(null);
    await expect(generate('i', 'p')).resolves.toBe('Claudeから');

    await forgetClaudeKey();
    expect(mockKeychain.size).toBe(0);
    await expect(generate('i', 'p')).resolves.toBe('iPhoneから');
    await expect(switchToClaude(null)).rejects.toMatchObject({ code: 'badKey' });
  });

  it('never falls back to the other one by itself', async () => {
    await switchToClaude(KEY);
    claude.mockRejectedValueOnce(new AiError('claude', 'offline', ''));
    await expect(generate('i', 'p')).rejects.toMatchObject({ code: 'offline' });
    mockKeychain.clear();
    await expect(generate('i', 'p')).rejects.toMatchObject({ code: 'badKey' });
    expect(device).not.toHaveBeenCalled();
  });
});

describe('pictures and files', () => {
  const page = [
    '散歩した ![海 \\[朝\\]](https://files.example/a_(1).jpg?sig=1) ![](https://files.example/c.jpg)',
    '<file source="https://files.example/b.pdf?sig=2">領収書</file>',
    '<unknown url="https://notion.so/x" alt="bookmark" />',
    '[地図](https://maps.example)',
  ].join('\n');

  it('are left out of what Claude gets', async () => {
    await switchToClaude(KEY);
    await generate('i', page);
    const sent = claude.mock.calls[0][2];
    expect(sent).not.toMatch(/files\.example|sig=|notion\.so|領収書/);
    expect(sent).toMatch('散歩した');
    expect(sent).toMatch('[地図](https://maps.example)');
  });

  it('are not worth a request on their own', async () => {
    await switchToClaude(KEY);
    await expect(generate('i', '![](https://files.example/a.jpg)')).rejects.toMatchObject({
      code: 'refused',
    });
    expect(claude).not.toHaveBeenCalled();
    expect(withoutFiles('ただの文')).toBe('ただの文');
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
    device.mockImplementation(async (_instructions, prompt) => {
      if (prompt.length > limit) throw new AiError('device', 'tooLong', '');
      return answer(prompt);
    });

  it('summarizes the halves together when the whole does not fit', async () => {
    limitedTo(250, (prompt) => `[${prompt[0]}]`);
    await summarizeText('i', long);
    expect(device.mock.calls.map(([, prompt]) => prompt)).toEqual([
      long,
      '前'.repeat(200),
      '後'.repeat(200),
      '[前]\n[後]',
    ]);
  });

  it('gives up when the summaries are no shorter', async () => {
    limitedTo(250, (prompt) => prompt);
    await expect(summarizeText('i', long)).rejects.toMatchObject({ code: 'tooLong' });
    expect(device).toHaveBeenCalledTimes(3);
  });

  it('does not retry for any other reason', async () => {
    device.mockRejectedValue(new AiError('device', 'refused', ''));
    await expect(summarizeText('i', long)).rejects.toMatchObject({ code: 'refused' });
    expect(device).toHaveBeenCalledTimes(1);
  });
});
