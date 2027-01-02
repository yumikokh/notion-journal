/** Reads and writes on the user's weekly-reflection database. */

import {
  fieldsToProperties,
  pageToWeeklyReflection,
  type ReflectionFields,
  type WeeklyReflection,
} from '@/features/reflect/weekly-reflection';
import { formatWeekLabel, type WeekRange } from '@/features/reflect/week-range';
import { nextDateKey } from '@/lib/date';

import type { NotionClient } from './client';
import { chunkText } from './mapping';
import type { ReflectionMapping } from './mapping-config';
import type { NotionPage } from './types';

/** What tells weekly reflections from the others in the same database. */
export function weeklyFilter(reflection: ReflectionMapping): unknown[] {
  const { type } = reflection.properties;
  return type ? [{ property: type, select: { equals: reflection.weeklyType } }] : [];
}

async function findWeekPage(
  client: NotionClient,
  reflection: ReflectionMapping,
  range: WeekRange,
): Promise<NotionPage | null> {
  const property = reflection.properties.date;
  const result = await client.queryDataSource<NotionPage>(reflection.dataSourceId, {
    filter: {
      and: [
        ...weeklyFilter(reflection),
        { property, date: { on_or_after: range.start } },
        { property, date: { before: nextDateKey(range.end) } },
      ],
    },
    sorts: [{ timestamp: 'created_time', direction: 'ascending' }],
    pageSize: 1,
  });
  return result.results?.[0] ?? null;
}

export async function fetchWeeklyReflection(
  client: NotionClient,
  reflection: ReflectionMapping,
  range: WeekRange,
): Promise<WeeklyReflection | null> {
  const page = await findWeekPage(client, reflection, range);
  if (!page) return null;
  const { markdown } = await client.getPageMarkdown(page.id);
  return pageToWeeklyReflection(page, markdown, range.start, range.end, reflection);
}

/**
 * Save the given fields for a week, creating its page if needed. The page is
 * always looked up first, so repeating a save can't create a second page.
 * `summary` goes into the page body, but only when the body is still empty:
 * what is already written there is never replaced.
 */
export async function saveWeeklyReflection(
  client: NotionClient,
  reflection: ReflectionMapping,
  range: WeekRange,
  fields: Partial<ReflectionFields>,
  summary: string,
): Promise<string> {
  const properties = fieldsToProperties(fields, reflection);
  const existing = await findWeekPage(client, reflection, range);

  let pageId: string;
  if (existing) {
    pageId = existing.id;
    if (Object.keys(properties).length > 0) await client.updatePage(pageId, { properties });
  } else {
    const { date, type } = reflection.properties;
    const created = await client.createPage<{ id: string }>(reflection.dataSourceId, {
      ...properties,
      title: { title: [{ text: { content: formatWeekLabel(range) } }] },
      [date]: { date: { start: range.end } }, // weekly pages sit on their Sunday
      ...(type ? { [type]: { select: { name: reflection.weeklyType } } } : {}),
    });
    pageId = created.id;
  }

  if (summary.trim() !== '') {
    const { markdown } = await client.getPageMarkdown(pageId);
    if (markdown.trim() === '') await client.appendBlocks(pageId, summaryBlocks(summary));
  }
  return pageId;
}

const BOLD_START = /^\*\*(.+?)\*\*/;

/** One paragraph to a line, which may begin with something in bold. */
function summaryBlocks(summary: string): unknown[] {
  return summary
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [marked, bold] = line.match(BOLD_START) ?? ['', ''];
      const plain = chunkText(line.slice(marked.length));
      return {
        object: 'block',
        type: 'paragraph',
        paragraph: {
          rich_text: [
            ...(bold ? [{ type: 'text', text: { content: bold }, annotations: { bold: true } }] : []),
            ...plain.map((content) => ({ type: 'text', text: { content } })),
          ],
        },
      };
    });
}
