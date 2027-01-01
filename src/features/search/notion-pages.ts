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

import type { SearchPage } from './text-index';

/** Hundred pages each: far more days than a life has. */
const MAX_REQUESTS = 400;

/** The database and the columns read from it: a change in either means other texts. */
function dailySource({ dataSourceId, properties: { date, feeling, diary } }: DailyMapping): string {
  return JSON.stringify([dataSourceId, date, feeling, diary]);
}

function reflectionSource({ dataSourceId, properties, weeklyType }: ReflectionMapping): string {
  return JSON.stringify([dataSourceId, properties, weeklyType]);
}

/** The sources the current mapping reads through. */
export function searchSources({ daily, reflection }: NotionMapping): string[] {
  return [daily && dailySource(daily), reflection && reflectionSource(reflection)].filter(
    (source) => source !== null,
  );
}

/** Oldest page first: with several for one date, that is the one the app shows. */
const OLDEST_FIRST = [{ timestamp: 'created_time', direction: 'ascending' }];

/** One page for each date, the first one winning. */
function byDate(pages: (SearchPage | null)[]): SearchPage[] {
  const found = new Map<string, SearchPage>();
  for (const page of pages) if (page && !found.has(page.date)) found.set(page.date, page);
  return [...found.values()];
}

async function listDays(client: NotionClient, daily: DailyMapping): Promise<SearchPage[]> {
  const source = dailySource(daily);
  const pages = await queryAll<NotionPage>(
    client,
    daily.dataSourceId,
    {
      filter: { property: daily.properties.date, date: { is_not_empty: true } },
      sorts: OLDEST_FIRST,
    },
    MAX_REQUESTS,
  );
  return byDate(
    pages.map((page) => {
      const entry = pageToMonthEntry(page, daily);
      return (
        entry && {
          id: page.id,
          source,
          kind: 'day',
          date: entry.date,
          feeling: isFeeling(entry.feeling) ? entry.feeling : null,
          edited: page.last_edited_time ?? '',
          columns: [entry.diary],
        }
      );
    }),
  );
}

async function listWeeks(
  client: NotionClient,
  reflection: ReflectionMapping,
): Promise<SearchPage[]> {
  const source = reflectionSource(reflection);
  const fields = mappedFields(reflection);
  const pages = await queryAll<NotionPage>(
    client,
    reflection.dataSourceId,
    {
      filter: {
        and: [
          ...weeklyFilter(reflection),
          { property: reflection.properties.date, date: { is_not_empty: true } },
        ],
      },
      sorts: OLDEST_FIRST,
    },
    MAX_REQUESTS,
  );
  return byDate(
    pages.map((page) => {
      const date = reflectionDate(page, reflection);
      return (
        date && {
          id: page.id,
          source,
          kind: 'week',
          date: weekStartOf(date),
          feeling: null,
          edited: page.last_edited_time ?? '',
          columns: fields.map((key) => readText(page, reflection.properties[key])),
        }
      ) || null;
    }),
  );
}

export async function listSearchPages(
  client: NotionClient,
  { daily, reflection }: NotionMapping,
): Promise<SearchPage[]> {
  return [
    ...(daily ? await listDays(client, daily) : []),
    ...(reflection ? await listWeeks(client, reflection) : []),
  ];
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
