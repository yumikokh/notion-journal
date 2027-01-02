/**
 * The user's own Claude API key, kept only in this device's Keychain. It is
 * sent to Anthropic and nowhere else, and never shown or logged.
 */

import * as SecureStore from 'expo-secure-store';

const KEY = 'nikki.claude_api_key';

/** Readable while the phone is locked, which is when the daily summary usually runs. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export function loadClaudeKey(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export async function saveClaudeKey(key: string): Promise<void> {
  // Saving over an existing item would keep the conditions that one has.
  await SecureStore.deleteItemAsync(KEY);
  await SecureStore.setItemAsync(KEY, key, OPTIONS);
}

export function clearClaudeKey(): Promise<void> {
  return SecureStore.deleteItemAsync(KEY);
}
