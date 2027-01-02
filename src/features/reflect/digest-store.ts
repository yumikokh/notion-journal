/**
 * Digests of weeks, kept on this device. They say which entries a topic is
 * about, which the page in the journal doesn't, and asking again costs money.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { queryClient } from '@/lib/query-client';
import { queryKeys } from '@/lib/query-keys';

import type { WeekDigest } from './week-digest';

export type StoredDigest = {
  /** The entries it was made from, as they were sent; '' while none were. */
  source: string;
  /** Null when there was nothing the AI could make of them. */
  digest: WeekDigest | null;
  /**
   * What was written to the journal once the week was over. '' when its page
   * already had words of its own; null while nothing has been decided.
   */
  page: string | null;
};

const NOTHING_YET: StoredDigest = { source: '', digest: null, page: null };

const storageKey = (weekStart: string) => `nikki.week_digest.${weekStart}`;

export async function loadDigest(weekStart: string): Promise<StoredDigest> {
  const raw = await AsyncStorage.getItem(storageKey(weekStart));
  try {
    return { ...NOTHING_YET, ...(JSON.parse(raw ?? '{}') as Partial<StoredDigest>) };
  } catch {
    return NOTHING_YET;
  }
}

export async function updateDigest(
  weekStart: string,
  change: Partial<StoredDigest>,
): Promise<void> {
  const next = { ...(await loadDigest(weekStart)), ...change };
  await AsyncStorage.setItem(storageKey(weekStart), JSON.stringify(next));
  queryClient.setQueryData(queryKeys.weekDigest(weekStart), next);
}
