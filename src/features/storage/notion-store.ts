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
import { getNotionClient, withDaily, withReflection } from '@/features/notion/session';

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
};
