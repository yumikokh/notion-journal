import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { useState } from 'react';
import { Share } from 'react-native';

import { loadNotionMapping } from '@/features/notion/mapping-config';
import { getNotionClient } from '@/features/notion/session';
import { outbox } from '@/features/outbox/instance';
import { queryKeys } from '@/lib/query-keys';

import { openDeviceStore } from './device-db';
import { journalToMarkdown } from './export-markdown';
import { saveJournalHome } from './home';
import { moveToNotion } from './move-to-notion';

/** Forget what was read from the previous home. */
function resetJournal(queryClient: QueryClient): void {
  void queryClient.resetQueries({ queryKey: ['journal'] });
  void queryClient.resetQueries({ queryKey: ['reflection'] });
}

/** Start (or go back to) keeping the journal on this device, without Notion. */
export function useStartOnDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      // Opened first: the app must not switch to a journal it can't write to.
      await openDeviceStore();
      await saveJournalHome('device');
      resetJournal(queryClient);
      void outbox.flush({ retryAll: true });
    },
  });
}

export function useSaveDeviceHabits() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (names: string[]) => (await openDeviceStore()).saveHabits(names),
    onSuccess: (_, names) => queryClient.setQueryData(queryKeys.deviceHabits, names),
  });
}

/** Hand the journal over as a Markdown file, through the share sheet. */
export function useExportJournal() {
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const file = new File(Paths.cache, 'nikki.md');
      file.write(await journalToMarkdown(await openDeviceStore()));
      await Share.share({ url: file.uri });
    },
  });
}

/** Copy everything to Notion, then make it the journal's home. */
export function useMoveToNotion() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const move = useMutation({
    mutationFn: async () => {
      // Anything just written has to be in the journal before it is copied.
      await outbox.flush({ retryAll: true });
      if (outbox.getState().operations.length > 0) {
        throw new Error('まだ保存できていない記録があります');
      }
      await moveToNotion({
        device: await openDeviceStore(),
        client: await getNotionClient(),
        mapping: await loadNotionMapping(),
        onProgress: (done, total) => setProgress({ done, total }),
      });
      await saveJournalHome('notion');
      resetJournal(queryClient);
    },
  });
  return { move, progress };
}
