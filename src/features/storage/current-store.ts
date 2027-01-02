import { openDeviceStore } from './device-db';
import { loadJournalHome } from './home';
import type { JournalStore } from './journal-store';
import { notionStore } from './notion-store';

/** The journal where it lives right now. */
export async function currentStore(): Promise<JournalStore> {
  return (await loadJournalHome()) === 'device' ? openDeviceStore() : notionStore;
}
