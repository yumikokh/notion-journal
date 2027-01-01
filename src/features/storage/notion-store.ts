import {
  appendPost,
  fetchBodies,
  fetchDay,
  fetchEarliestDate,
  fetchEntries,
  removeCover,
  setDayCover,
  updateDay,
} from '@/features/notion/journal-api';
import { emptySnapshot, pageToSnapshot } from '@/features/notion/mapping';
import {
  fetchReflectionDates,
  fetchWeeklyReflection,
  saveWeeklyReflection,
} from '@/features/notion/reflection-api';
import { loadNotionMapping } from '@/features/notion/mapping-config';
import { getNotionClient, withDaily, withReflection } from '@/features/notion/session';
import { listSearchPages, readSearchBody, searchSources } from '@/features/search/notion-pages';

import { openTextIndex } from './device-db';
import type { JournalStore } from './journal-store';

/** The journal in the user's Notion, through whatever is connected and mapped right now. */
export const notionStore: JournalStore = {
  readDay: (date) =>
    withDaily(async (client, daily) => {
      const day = await fetchDay(client, daily, date);
      return day ? pageToSnapshot(day.page, day.bodyMarkdown, date, daily) : emptySnapshot(date);
    }),
  readEntries: (start, end) =>
    withDaily((client, daily) => fetchEntries(client, daily, start, end)),
  readEarliestDate: () => withDaily(fetchEarliestDate),
  readBodies: (entries) => withDaily((client) => fetchBodies(client, entries)),

  appendPost: (date, post, { isRetry }) =>
    withDaily((client, daily) => appendPost(client, daily, date, post, { checkExisting: isRetry })),
  updateDay: (date, patch) => withDaily((client, daily) => updateDay(client, daily, date, patch)),
  setCover: (date, photo) => withDaily((client, daily) => setDayCover(client, daily, date, photo)),
  removeCover: async ({ pageId }) => removeCover(await getNotionClient(), pageId),

  readReflection: (range) =>
    withReflection((client, reflection) => fetchWeeklyReflection(client, reflection, range)),
  readReflectionDates: () => withReflection(fetchReflectionDates),
  saveReflection: (range, fields, summary) =>
    withReflection((client, reflection) =>
      saveWeeklyReflection(client, reflection, range, fields, summary),
    ),

  // Notion can only search titles, so the texts are searched on this device.
  readTexts: async () => {
    const [index, mapping] = await Promise.all([openTextIndex(), loadNotionMapping()]);
    return index.read(searchSources(mapping));
  },
  refreshTexts: (onProgress) =>
    withDaily(async (client) => {
      const [index, mapping] = await Promise.all([openTextIndex(), loadNotionMapping()]);
      await index.refresh({
        list: () => listSearchPages(client, mapping),
        readBody: (pageId) => readSearchBody(client, pageId),
        onProgress,
      });
    }),
};
