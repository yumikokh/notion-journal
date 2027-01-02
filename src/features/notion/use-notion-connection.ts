import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import { outbox } from '@/features/outbox/instance';
import { openTextIndex } from '@/features/storage/device-db';
import { peekJournalHome } from '@/features/storage/home';

import {
  loadNotionMapping,
  peekNotionMapping,
  subscribeNotionMapping,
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

/** Drop the texts kept for searching. They belong to the databases that were chosen. */
async function forgetTexts(): Promise<void> {
  await (await openTextIndex()).clear();
}

/** Connect / disconnect actions. */
export function useNotionConnection() {
  const queryClient = useQueryClient();

  const onConnected = () => {
    // Another workspace: its databases are still to be chosen.
    if (!peekNotionMapping()?.daily) void forgetTexts().catch(() => {});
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
    mutationFn: async () => {
      // Not being able to must not keep anybody connected.
      await forgetTexts().catch(() => {});
      await disconnectNotion();
    },
    onSuccess: () => {
      // Another workspace's days must not show up after switching accounts.
      // A journal on this device has nothing to do with it and stays on screen.
      if (peekJournalHome() !== 'device') queryClient.clear();
    },
  });

  return { connect, connectToken, disconnect };
}

export { NotionOAuthCancelledError };
