import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient, focusManager, type Query } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { AppState } from 'react-native';

const ONE_DAY_MS = 1000 * 60 * 60 * 24;

// Freshness is automatic, not a button: coming back to the app (typically
// after editing in the Notion app) counts as "focus", and every stale query
// refetches. staleTime below keeps quick app-switches from spamming Notion.
focusManager.setEventListener((handleFocus) => {
  const sub = AppState.addEventListener('change', (state) => {
    handleFocus(state === 'active');
  });
  return () => sub.remove();
});

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: true,
      staleTime: 60_000,
      // gcTime must exceed the persister maxAge below, otherwise restored
      // queries are immediately garbage-collected on next tick.
      gcTime: ONE_DAY_MS * 7,
    },
    mutations: {
      retry: 0,
    },
  },
});

/**
 * Give what couldn't be read another go. Screens in the tab bar stay mounted,
 * so a read that failed without a connection would otherwise keep its error
 * until the app is left and reopened.
 */
export function retryFailedQueries(client: QueryClient): Promise<void> {
  return client.refetchQueries({
    type: 'active',
    predicate: (query) => query.state.status === 'error',
  });
}

const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'nikki-query-cache',
  throttleTime: 1000,
});

/**
 * Persist what the user reads — journal and reflections — so screens show
 * up instantly (and without a connection) on cold start, then revalidate in
 * the background. Failed or unfinished queries are never written out.
 */
export function shouldPersistQuery(query: Query): boolean {
  const [root] = query.queryKey;
  return query.state.status === 'success' && (root === 'journal' || root === 'reflection');
}

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister: asyncStoragePersister,
  maxAge: ONE_DAY_MS * 7,
  // Bump when the cached shape changes incompatibly so old payloads are dropped.
  buster: 'v2',
  dehydrateOptions: {
    shouldDehydrateQuery: shouldPersistQuery,
  },
};
