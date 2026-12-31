/**
 * Where the journal lives: in the user's Notion, or only on this device.
 * There is always exactly one home. Moving from the device to Notion copies
 * everything over first and then switches (see move-to-notion.ts); the two
 * are never kept in sync.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'nikki.journal_home';

export type JournalHome = 'device' | 'notion';

type Listener = () => void;

let current: JournalHome | undefined; // undefined = not read yet
const listeners = new Set<Listener>();

function publish(next: JournalHome): void {
  current = next;
  listeners.forEach((listener) => listener());
}

/** Notion unless the user chose the device, which is how it was before there was a choice. */
export async function loadJournalHome(): Promise<JournalHome> {
  if (current) return current;
  const stored = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  // A save may have landed while the read was in flight.
  if (!current) publish(stored === 'device' ? 'device' : 'notion');
  return current ?? 'notion';
}

export async function saveJournalHome(home: JournalHome): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, home);
  publish(home);
}

/** Synchronous view for `useSyncExternalStore`; undefined until first read. */
export function peekJournalHome(): JournalHome | undefined {
  return current;
}

export function subscribeJournalHome(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test helper — forget the in-memory copy between cases. */
export function resetJournalHomeCache(): void {
  current = undefined;
}
