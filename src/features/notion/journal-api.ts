/**
 * Reads and writes on the user's daily database.
 *
 * Writes never replace a page body: posts are appended as new blocks and
 * everything else goes to individual properties, so nothing the user wrote
 * in Notion can be lost and there are no conflicts to resolve.
 */

import { bodyHasPost, postToBlock, type Post } from '@/features/today/post';
import { formatJournalTitle, nextDateKey, parseDateKey } from '@/lib/date';

import { NotionApiError, queryAll, type NotionClient } from './client';
import { dayPatchToProperties, pageToMonthEntry, readDate, type DayPatch } from './mapping';
import type { DailyMapping } from './mapping-config';
import type { MonthEntry, NotionPage } from './types';

/**
 * Pages this session has seen or created, by data source + date. A page
 * created a moment ago may not show up in queries yet; without this the
 * second post of the day could create a second page.
 */
const knownPages = new Map<string, Promise<string>>();

function pageKey(daily: DailyMapping, date: string): string {
  return `${daily.dataSourceId}/${date}`;
}

/** Test helper / called when the connection or mapping changes. */
export function forgetKnownPages(): void {
  knownPages.clear();
}

async function findDayPage(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
): Promise<NotionPage | null> {
  const result = await client.queryDataSource<NotionPage>(daily.dataSourceId, {
    filter: { property: daily.properties.date, date: { equals: date } },
    // Oldest first, so a day with several pages always resolves to the same one.
    sorts: [{ timestamp: 'created_time', direction: 'ascending' }],
    pageSize: 1,
  });
  return result.results?.[0] ?? null;
}

/** The remembered page of a day, unless it was deleted or moved to another date. */
async function readKnownPage(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
): Promise<NotionPage | null> {
  const known = knownPages.get(pageKey(daily, date));
  if (!known) return null;
  try {
    const page = await client.getPage<NotionPage & { in_trash?: boolean }>(await known);
    if (!page.in_trash && readDate(page, daily.properties.date) === date) return page;
  } catch (err) {
    if (!isPageGone(err)) throw err;
  }
  knownPages.delete(pageKey(daily, date));
  return null;
}

/** A day's page with its body; null when the day has no page yet. */
export async function fetchDay(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
): Promise<{ page: NotionPage; bodyMarkdown: string } | null> {
  const page =
    (await readKnownPage(client, daily, date)) ?? (await findDayPage(client, daily, date));
  if (!page) return null;
  knownPages.set(pageKey(daily, date), Promise.resolve(page.id));
  const { markdown } = await client.getPageMarkdown(page.id);
  return { page, bodyMarkdown: markdown };
}

async function findOrCreateDayPage(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
): Promise<string> {
  const existing = await findDayPage(client, daily, date);
  if (existing) return existing.id;
  const created = await client.createPage<{ id: string }>(daily.dataSourceId, {
    // `title` is the title column's fixed property id, whatever its name is.
    title: { title: [{ text: { content: formatJournalTitle(parseDateKey(date)) } }] },
    [daily.properties.date]: { date: { start: date } },
  });
  return created.id;
}

/** Id of the day's page, creating the page if there is none. */
export function ensureDayPage(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
): Promise<string> {
  const key = pageKey(daily, date);
  const known = knownPages.get(key);
  if (known) return known;
  // Stored as a promise so that simultaneous callers share one creation.
  const pending = findOrCreateDayPage(client, daily, date);
  knownPages.set(key, pending);
  pending.catch(() => {
    if (knownPages.get(key) === pending) knownPages.delete(key);
  });
  return pending;
}

/** The page we remembered was deleted in Notion since. */
function isPageGone(err: unknown): boolean {
  return (
    err instanceof NotionApiError &&
    (err.status === 404 || (err.status === 400 && /archived|in_trash/i.test(err.detail)))
  );
}

/** Run a write against the day's page, looking the page up again if it's gone. */
async function withDayPage(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
  write: (pageId: string) => Promise<void>,
): Promise<string> {
  const key = pageKey(daily, date);
  const wasRemembered = knownPages.has(key);
  const pageId = await ensureDayPage(client, daily, date);
  try {
    await write(pageId);
    return pageId;
  } catch (err) {
    if (!wasRemembered || !isPageGone(err)) throw err;
    knownPages.delete(key);
    const freshId = await ensureDayPage(client, daily, date);
    await write(freshId);
    return freshId;
  }
}

/**
 * Append a post to the day's page. With `checkExisting`, first look whether
 * it already arrived — an earlier attempt may have reached Notion even
 * though its reply never reached us.
 */
export function appendPost(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
  post: Post,
  options: { checkExisting: boolean },
): Promise<string> {
  return withDayPage(client, daily, date, async (pageId) => {
    if (options.checkExisting) {
      const { markdown } = await client.getPageMarkdown(pageId);
      if (bodyHasPost(markdown, post)) return;
    }
    await client.appendBlocks(pageId, [postToBlock(post)]);
  });
}

/** Notion takes at most this many blocks in one request. */
const MAX_BLOCKS = 100;

/** Append the posts a day's page doesn't have yet, in order. Safe to repeat. */
export function appendMissingPosts(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
  posts: Post[],
): Promise<string> {
  return withDayPage(client, daily, date, async (pageId) => {
    const { markdown } = await client.getPageMarkdown(pageId);
    const missing = posts.filter((post) => !bodyHasPost(markdown, post));
    for (let i = 0; i < missing.length; i += MAX_BLOCKS) {
      await client.appendBlocks(pageId, missing.slice(i, i + MAX_BLOCKS).map(postToBlock));
    }
  });
}

/** Write day-level fields; only the ones in the patch are touched. */
export function updateDay(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
  patch: DayPatch,
): Promise<string> {
  return withDayPage(client, daily, date, async (pageId) => {
    const properties = dayPatchToProperties(patch, daily);
    if (Object.keys(properties).length === 0) return;
    await client.updatePage(pageId, { properties });
  });
}

/** Every entry between two dates (inclusive). */
export async function fetchEntries(
  client: NotionClient,
  daily: DailyMapping,
  start: string,
  end: string,
): Promise<MonthEntry[]> {
  const property = daily.properties.date;
  const pages = await queryAll<NotionPage>(client, daily.dataSourceId, {
    filter: {
      and: [
        { property, date: { on_or_after: start } },
        // Exclusive bound: `on_or_before` would miss entries that carry a time.
        { property, date: { before: nextDateKey(end) } },
      ],
    },
    sorts: [{ timestamp: 'created_time', direction: 'ascending' }],
  });
  const byDate = new Map<string, MonthEntry>();
  for (const page of pages) {
    const entry = pageToMonthEntry(page, daily);
    if (entry && !byDate.has(entry.date)) byDate.set(entry.date, entry);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Date of the oldest entry; null when the database is empty. */
export async function fetchEarliestDate(
  client: NotionClient,
  daily: DailyMapping,
): Promise<string | null> {
  const property = daily.properties.date;
  const result = await client.queryDataSource<NotionPage>(daily.dataSourceId, {
    filter: { property, date: { is_not_empty: true } },
    sorts: [{ property, direction: 'ascending' }],
    pageSize: 1,
  });
  const first = result.results?.[0];
  return first ? readDate(first, property) : null;
}

/** Upload a photo and set it as the day's page cover. */
export async function setDayCover(
  client: NotionClient,
  daily: DailyMapping,
  date: string,
  file: { bytes: Uint8Array; filename: string; mimeType: string },
): Promise<string> {
  const upload = await client.createFileUpload();
  await client.sendFileUpload(upload.id, file);
  return withDayPage(client, daily, date, async (pageId) => {
    await client.updatePage(pageId, {
      cover: { type: 'file_upload', file_upload: { id: upload.id } },
    });
  });
}

export async function removeCover(client: NotionClient, pageId: string): Promise<void> {
  await client.updatePage(pageId, { cover: null });
}

/** Page bodies by date. Fetched a few at a time to stay under Notion's rate limit. */
export async function fetchBodies(
  client: NotionClient,
  entries: Pick<MonthEntry, 'date' | 'pageId'>[],
): Promise<Record<string, string>> {
  const bodies: Record<string, string> = {};
  for (let i = 0; i < entries.length; i += 3) {
    await Promise.all(
      entries.slice(i, i + 3).map(async ({ date, pageId }) => {
        bodies[date] = (await client.getPageMarkdown(pageId)).markdown;
      }),
    );
  }
  return bodies;
}
