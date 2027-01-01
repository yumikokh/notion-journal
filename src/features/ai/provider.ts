/**
 * Which AI writes. It is the phone's own unless the user agreed to send
 * their journal to Claude, and that is asked every time they switch to it.
 * Kept apart from the key, which outlives the app in the Keychain: after a
 * new install nothing is sent before they have agreed again.
 */

import { AiError, type AiProvider } from '@/lib/ai-error';
import { StoredValue, useStoredValue } from '@/lib/stored-value';

import { checkClaudeKey } from './claude-client';
import { clearClaudeKey, loadClaudeKey, saveClaudeKey } from './claude-key';

export const aiProvider = new StoredValue<AiProvider>('nikki.ai_provider', (raw) =>
  raw === 'claude' ? 'claude' : 'device',
);

export function useAiProvider(): AiProvider | undefined {
  return useStoredValue(aiProvider);
}

/** Call only once the user has agreed. Without a new key, the saved one is used. */
export async function switchToClaude(newKey: string | null): Promise<void> {
  const key = newKey?.trim() || (await loadClaudeKey());
  if (!key) throw new AiError('claude', 'badKey', 'no key');
  await checkClaudeKey(key);
  if (newKey) await saveClaudeKey(key);
  await aiProvider.save('claude');
}

/** The key stays, to be able to come back without typing it again. */
export function switchToDevice(): Promise<void> {
  return aiProvider.save('device');
}

export async function forgetClaudeKey(): Promise<void> {
  await switchToDevice();
  await clearClaudeKey();
}
