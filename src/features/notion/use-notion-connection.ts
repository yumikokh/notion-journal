import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import { outbox } from '@/features/outbox/instance';

import {
  habitsOf,
  loadNotionMapping,
  peekNotionMapping,
  subscribeNotionMapping,
  type HabitDef,
  type NotionMapping,
} from './mapping-config';
import { NotionOAuthCancelledError, runNotionOAuthFlow } from './notion-oauth-client';
import { connectWithOAuthCode, connectWithToken, disconnectNotion } from './session';
import {
  loadCredentials,
  peekCredentials,
  subscribeCredentials,
  type NotionCredentials,
} from './token-store';

/** The stored credentials; undefined while the Keychain is being read. */
export function useNotionCredentials(): NotionCredentials | null | undefined {
  useEffect(() => {
    void loadCredentials();
  }, []);
  return useSyncExternalStore(subscribeCredentials, peekCredentials);
}

/** The user's database mapping; undefined while it is being read. */
export function useNotionMapping(): NotionMapping | undefined {
  useEffect(() => {
    void loadNotionMapping();
  }, []);
  return useSyncExternalStore(subscribeNotionMapping, peekNotionMapping);
}

/** Habits the user tracks — empty when their database has no checkboxes mapped. */
export function useHabits(): HabitDef[] {
  const mapping = useNotionMapping();
  return habitsOf(mapping?.daily ?? null);
}

export type SetupState = 'loading' | 'connect' | 'choose-database' | 'ready';

/** How far this device has been set up; drives onboarding vs. the app. */
export function useSetupState(): SetupState {
  const credentials = useNotionCredentials();
  const mapping = useNotionMapping();
  if (credentials === undefined || mapping === undefined) return 'loading';
  if (credentials === null) return 'connect';
  return mapping.daily ? 'ready' : 'choose-database';
}

/** Connect / disconnect actions. */
export function useNotionConnection() {
  const queryClient = useQueryClient();

  const onConnected = () => {
    void outbox.flush({ retryAll: true });
    void queryClient.invalidateQueries();
  };

  const connect = useMutation({
    mutationFn: async () => connectWithOAuthCode(await runNotionOAuthFlow()),
    onSuccess: onConnected,
  });

  /** For people who made their own integration instead of signing in. */
  const connectToken = useMutation({ mutationFn: connectWithToken, onSuccess: onConnected });

  const disconnect = useMutation({
    mutationFn: disconnectNotion,
    // Another workspace's days must not show up after switching accounts.
    onSuccess: () => queryClient.clear(),
  });

  return { connect, connectToken, disconnect };
}

export { NotionOAuthCancelledError };
