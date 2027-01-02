/** Which pages of the user's Notion can be searched, and what is on them. */

import { isFeeling } from '@/features/journal/feelings';
import { NotionApiError, queryAll, type NotionClient } from '@/features/notion/client';
import { pageToMonthEntry, readText } from '@/features/notion/mapping';
import type {
  DailyMapping,
  NotionMapping,
  ReflectionMapping,
} from '@/features/notion/mapping-config';
import { weeklyFilter } from '@/features/notion/reflection-api';
import type { NotionPage } from '@/features/notion/types';
import { weekStartOf } from '@/features/reflect/week-range';
import { mappedFields, reflectionDate } from '@/features/reflect/weekly-reflection';

import { spellings } from './find';
import type { SearchPage, SearchSource } from './text-index';

/** A hundred pages each: far more days than a life has. */
const MAX_REQUESTS = 400;

/** The database and the columns read from it: a change in either means other texts. */
export function dailyKey({ dataSourceId, properties }: DailyMapping): string {
  const { date, feeling, diary } = properties;
  return JSON.stringify([dataSourceId, date, feeling, diary]);
}

export function reflectionKey({ dataSourceId, properties, weeklyType }: ReflectionMapping): string {
  return JSON.stringify([dataSourceId, properties, weeklyType]);
}

/** The sources the current mapping reads through. */
export function sourceKeys({ daily, reflection }: NotionMapping): string[] {
  return [daily && dailyKey(daily), reflection && reflectionKey(reflection)].filter(
    (key) => key !== null,
  );
}

/** A day's page; null when it has no date. */
export function dayPage(page: NotionPage, daily: DailyMapping): SearchPage | null {
  const entry = pageToMonthEntry(page, daily);
  return (
    entry && {
      id: page.id,
      source: dailyKey(daily),
      kind: 'day',
      date: entry.date,
      feeling: isFeeling(entry.feeling) ? entry.feeling : null,
      created: page.created_time ?? '',
      edited: page.last_edited_time ?? '',
      columns: [entry.diary],
    }
  );
}

function weekPage(page: NotionPage, reflection: ReflectionMapping): SearchPage | null {
  const date = reflectionDate(page, reflection);
  if (!date) return null;
  return {
    id: page.id,
    source: reflectionKey(reflection),
    kind: 'week',
    date: weekStartOf(date),
    feeling: null,
    created: page.created_time ?? '',
    edited: page.last_edited_time ?? '',
    columns: mappedFields(reflection).map((key) => readText(page, reflection.properties[key])),
  };
}

type Database = {
  key: string;
  kind: SearchPage['kind'];
  dataSourceId: string;
  date: string;
  /** The text columns the app reads. */
  columns: string[];
  /** What tells its pages from others in the same database. */
  only: unknown[];
  toPage(page: NotionPage): SearchPage | null;
};

function searchSource(
  client: NotionClient,
  { key, kind, dataSourceId, date, columns, only, toPage }: Database,
): SearchSource {
  const newestFirst = [
    { property: date, direction: 'descending' },
    { timestamp: 'created_time', direction: 'ascending' },
  ];
  const hasDate = { property: date, date: { is_not_empty: true } };
  const present = (pages: NotionPage[]) => pages.map(toPage).filter((page) => page !== null);

  return {
    key,
    kind,
    changedSince: async (time) => {
      const changed = { timestamp: 'last_edited_time', last_edited_time: { on_or_after: time } };
      const filters = time ? [...only, changed] : only;
      const results = await queryAll<NotionPage>(
        client,
        dataSourceId,
        { filter: filters.length > 0 ? { and: filters } : undefined },
        MAX_REQUESTS,
      );
      return {
        pages: present(results),
        gone: results.filter((page) => !toPage(page)).map((page) => page.id),
      };
    },
    before: async (day, limit) => {
      const { results, has_more } = await client.queryDataSource<NotionPage>(dataSourceId, {
        filter: { and: [...only, day ? { property: date, date: { before: day } } : hasDate] },
        sorts: newestFirst,
        pageSize: limit,
      });
      return { pages: present(results), more: has_more === true };
    },
    find: async (words, cursor) => {
      if (columns.length === 0) return { pages: [], next: null };
      const { results, next_cursor } = await client.queryDataSource<NotionPage>(dataSourceId, {
        filter: {
          and: [
            ...only,
            hasDate,
            ...words.map((word) => ({
              or: columns.flatMap((property) =>
                spellings(word).map((contains) => ({ property, rich_text: { contains } })),
              ),
            })),
          ],
        },
        sorts: newestFirst,
        startCursor: cursor,
      });
      return { pages: present(results), next: next_cursor ?? null };
    },
  };
}

export function searchSources(
  client: NotionClient,
  { daily, reflection }: NotionMapping,
): SearchSource[] {
  const databases: (Database | null)[] = [
    daily && {
      key: dailyKey(daily),
      kind: 'day',
      dataSourceId: daily.dataSourceId,
      date: daily.properties.date,
      columns: daily.properties.diary ? [daily.properties.diary] : [],
      only: [],
      toPage: (page) => dayPage(page, daily),
    },
    reflection && {
      key: reflectionKey(reflection),
      kind: 'week',
      dataSourceId: reflection.dataSourceId,
      date: reflection.properties.date,
      columns: mappedFields(reflection).flatMap((key) => reflection.properties[key] ?? []),
      only: weeklyFilter(reflection),
      toPage: (page) => weekPage(page, reflection),
    },
  ];
  return databases
    .filter((database) => database !== null)
    .map((database) => searchSource(client, database));
}

/** A page's body; null when it was deleted since it was listed. */
export async function readSearchBody(client: NotionClient, pageId: string): Promise<string | null> {
  try {
    return (await client.getPageMarkdown(pageId)).markdown;
  } catch (error) {
    if (error instanceof NotionApiError && error.status === 404) return null;
    throw error;
  }
}
