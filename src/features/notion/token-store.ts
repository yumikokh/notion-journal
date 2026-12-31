/**
 * The user's own Notion credentials, stored only in this device's Keychain
 * (expo-secure-store). Nothing here is ever sent to our server, except the
 * refresh token when Notion asks for a renewal (see session.ts).
 */

import * as SecureStore from 'expo-secure-store';

const KEY = 'nikki.notion_credentials';

/**
 * Readable while the phone is locked (once it has been unlocked after a
 * restart): the daily summary is usually written at night.
 */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export type NotionCredentials = {
  /** 'oauth' = signed in through Notion; 'internal' = pasted integration token. */
  authType: 'oauth' | 'internal';
  accessToken: string;
  refreshToken: string | null;
  workspaceName: string | null;
  connectedAt: string; // ISO 8601
};

type Listener = () => void;

let current: NotionCredentials | null | undefined; // undefined = not read yet
const listeners = new Set<Listener>();

function publish(next: NotionCredentials | null): void {
  current = next;
  listeners.forEach((listener) => listener());
}

function parse(raw: string | null): NotionCredentials | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<NotionCredentials>;
    if (typeof value.accessToken !== 'string' || value.accessToken.length === 0) return null;
    return {
      authType: value.authType === 'oauth' ? 'oauth' : 'internal',
      accessToken: value.accessToken,
      refreshToken: value.refreshToken ?? null,
      workspaceName: value.workspaceName ?? null,
      connectedAt: value.connectedAt ?? '',
    };
  } catch {
    return null;
  }
}

export async function loadCredentials(): Promise<NotionCredentials | null> {
  if (current !== undefined) return current;
  const stored = parse(await SecureStore.getItemAsync(KEY));
  // A save may have landed while the Keychain read was in flight.
  if (current === undefined) publish(stored);
  return current ?? null;
}

export async function saveCredentials(credentials: NotionCredentials): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(credentials), OPTIONS);
  publish(credentials);
}

/**
 * Credentials saved before there was a daily summary can only be read while
 * the phone is unlocked, and saving over them doesn't change that.
 */
export async function allowReadingWhileLocked(): Promise<void> {
  const credentials = await loadCredentials();
  if (!credentials) return;
  await SecureStore.deleteItemAsync(KEY);
  await SecureStore.setItemAsync(KEY, JSON.stringify(credentials), OPTIONS);
}

export async function clearCredentials(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
  publish(null);
}

/** Synchronous view for `useSyncExternalStore`; undefined until first read. */
export function peekCredentials(): NotionCredentials | null | undefined {
  return current;
}

export function subscribeCredentials(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test helper — forget the in-memory copy between cases. */
export function resetCredentialsCache(): void {
  current = undefined;
}
