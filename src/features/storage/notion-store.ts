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
import {
  dailyKey,
  dayPage,
  readSearchBody,
  reflectionKey,
  searchSources,
  sourceKeys,
} from '@/features/search/notion-pages';
import type { TextWriter } from '@/features/search/text-index';

import { openTextIndex } from './device-db';
import type { JournalStore } from './journal-store';

/** Keep what is read anyway for the search, which then needn't ask for it. */
async function noting<T>(
  read: () => Promise<T>,
  note: (write: TextWriter, found: T) => Promise<void>,
): Promise<T> {
  const index = await openTextIndex().catch(() => null);
  const write = index?.writer();
  const found = await read();
  // The search is an extra here; it must not get in the way of reading.
  if (write) await note(write, found).catch(() => {});
  return found;
}

/** The journal in the user's Notion, through whatever is connected and mapped right now. */
export const notionStore: JournalStore = {
  readDay: (date) =>
    withDaily(async (client, daily) => {
      const day = await noting(
        () => fetchDay(client, daily, date),
        async (write, found) => {
          const page = found && dayPage(found.page, daily);
          if (!found) await write.removeDate(dailyKey(daily), date);
          else if (page) await write.page(page, found.bodyMarkdown);
        },
      );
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
    withReflection((client, reflection) =>
      noting(
        () => fetchWeeklyReflection(client, reflection, range),
        async (write, found) => {
          if (!found) await write.removeDate(reflectionKey(reflection), range.start);
        },
      ),
    ),
  readReflectionDates: () => withReflection(fetchReflectionDates),
  saveReflection: (range, fields, summary) =>
    withReflection((client, reflection) =>
      saveWeeklyReflection(client, reflection, range, fields, summary),
    ),

  readTexts: async () => {
    const [index, mapping] = await Promise.all([openTextIndex(), loadNotionMapping()]);
    return index.read(sourceKeys(mapping));
  },
  refreshTexts: (options) =>
    withDaily(async (client) => {
      const [index, mapping] = await Promise.all([openTextIndex(), loadNotionMapping()]);
      await index.refresh({
        ...options,
        sources: searchSources(client, mapping),
        readBody: (pageId) => readSearchBody(client, pageId),
      });
    }),
  findTexts: (words, cursor) =>
    withDaily(async (client) => {
      const [index, mapping] = await Promise.all([openTextIndex(), loadNotionMapping()]);
      const write = index.writer();
      const next = await Promise.all(
        searchSources(client, mapping).map(async (source, i) => {
          if (cursor && !cursor[i]) return null;
          const found = await source.find(words, cursor?.[i] ?? undefined);
          await write.list(found.pages);
          return found.next;
        }),
      );
      return next.some((at) => at !== null) ? next : null;
    }),
};
