import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { outbox } from '@/features/outbox/instance';
import { openDeviceStore } from '@/features/storage/device-db';
import { loadJournalHome } from '@/features/storage/home';
import { queryKeys } from '@/lib/query-keys';

import { forgetKnownPages } from './journal-api';
import { saveNotionMapping, type NotionMapping } from './mapping-config';
import { getNotionClient } from './session';
import { createTemplate } from './template';
import { getDataSourceSummary, listDataSources, listSharedPages } from './workspace-api';

/** Databases the connection can see. */
export function useDataSources(enabled = true) {
  return useQuery({
    queryKey: queryKeys.dataSources,
    queryFn: async () => listDataSources(await getNotionClient()),
    enabled,
    // People go to Notion to share a database and come right back.
    staleTime: 0,
  });
}

/** One database with its current columns. */
export function useDataSource(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.dataSources, id],
    queryFn: async () => getDataSourceSummary(await getNotionClient(), id ?? ''),
    enabled: id !== undefined,
    staleTime: 0,
  });
}

/** Pages the template could be created in. */
export function useSharedPages() {
  return useQuery({
    queryKey: queryKeys.sharedPages,
    queryFn: async () => listSharedPages(await getNotionClient()),
    staleTime: 0,
  });
}

/** Switch the app over to a mapping, dropping what was read through the old one. */
export function useSaveMapping(): (mapping: NotionMapping) => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    async (mapping) => {
      await saveNotionMapping(mapping);
      forgetKnownPages();
      void outbox.flush({ retryAll: true });
      void queryClient.resetQueries({ queryKey: ['journal'] });
      void queryClient.resetQueries({ queryKey: ['reflection'] });
    },
    [queryClient],
  );
}

/** Create the template inside a page and start using it. */
export function useCreateTemplate() {
  const save = useSaveMapping();
  return useMutation({
    mutationFn: async (parentPageId: string) => {
      // Someone moving here from the device keeps the habits they track.
      const onDevice = (await loadJournalHome()) === 'device';
      const habits = onDevice ? await (await openDeviceStore()).readHabits() : undefined;
      await save(await createTemplate(await getNotionClient(), parentPageId, habits));
    },
  });
}
