/**
 * supabase-js auth storage adapter backed by expo-secure-store, so the
 * Supabase session (used for anonymous auth → per-user Notion config) lives
 * in the iOS Keychain instead of AsyncStorage.
 */

import * as SecureStore from 'expo-secure-store';

/**
 * expo-secure-store keys may only contain alphanumeric characters, `.`, `-`,
 * and `_`. supabase-js storage keys (e.g. `sb-<project-ref>-auth-token`) are
 * normally already safe, but this escapes anything else so an unexpected key
 * never throws at the native layer.
 */
function sanitizeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, (ch) => `_${ch.charCodeAt(0).toString(16)}_`);
}

export const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(sanitizeKey(key));
  },
  async setItem(key: string, value: string): Promise<void> {
    await SecureStore.setItemAsync(sanitizeKey(key), value);
  },
  async removeItem(key: string): Promise<void> {
    await SecureStore.deleteItemAsync(sanitizeKey(key));
  },
};
