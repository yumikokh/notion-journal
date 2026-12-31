/** The app's outbox, wired to device storage and Notion. */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { rescheduleFromCache } from '@/features/notifications/reschedule-from-cache';
import { describeError } from '@/features/notion/describe-error';
import { queryClient, retryFailedQueries } from '@/lib/query-client';
import { queryKeys } from '@/lib/query-keys';

import { classifyFailure, deliverOperation } from './deliver';
import { Outbox, type OutboxState } from './outbox';

const STORAGE_KEY = 'nikki.outbox';

export const outbox = new Outbox({
  storage: {
    load: () => AsyncStorage.getItem(STORAGE_KEY),
    save: (value) => AsyncStorage.setItem(STORAGE_KEY, value),
  },
  deliver: async (operation) => {
    await deliverOperation(queryClient, operation);
    // Notion is reachable, so reads that failed can succeed now.
    void retryFailedQueries(queryClient);
    // A day that just got its first entry no longer needs its reminder. In the
    // background the month isn't loaded, and every day would look empty.
    if (
      operation.kind !== 'reflection' &&
      queryClient.getQueryData(queryKeys.month(operation.date.slice(0, 7)))
    ) {
      void rescheduleFromCache(queryClient).catch(() => {});
    }
  },
  classify: classifyFailure,
  describe: describeError,
  schedule: (callback, ms) => {
    const timer = setTimeout(callback, ms);
    return () => clearTimeout(timer);
  },
  newId: randomUUID,
});

export function useOutbox(): OutboxState {
  return useSyncExternalStore(outbox.subscribe, outbox.getState);
}

/** Mount once at the app root: deliver leftovers on launch and on return. */
export function useOutboxSync(): void {
  useEffect(() => {
    void outbox.flush();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void outbox.flush({ retryAll: true });
    });
    return () => sub.remove();
  }, []);
}
