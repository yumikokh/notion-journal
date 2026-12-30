/** What the connection can see: identity, data sources, and shared pages. */

import type { NotionClient } from './client';
import { readTitle } from './mapping';
import type { DataSourceProperty, DataSourceSummary } from './mapping-config';
import type { NotionPage } from './types';

const MAX_SEARCH_PAGES = 5;

type RawOption = { id?: string; name: string };
type RawProperty = {
  id: string;
  name?: string;
  type: string;
  select?: { options?: RawOption[] };
  status?: { options?: RawOption[]; groups?: { name: string; option_ids?: string[] }[] };
  relation?: { data_source_id?: string };
};
type RawDataSource = {
  id: string;
  title?: { plain_text?: string }[];
  properties?: Record<string, RawProperty>;
};

function toProperty(name: string, raw: RawProperty): DataSourceProperty {
  const property: DataSourceProperty = { name, type: raw.type };
  if (raw.type === 'select') {
    property.options = (raw.select?.options ?? []).map((o) => o.name);
  }
  if (raw.type === 'status') {
    const options = raw.status?.options ?? [];
    const groups = raw.status?.groups ?? [];
    // Groups run To-do → In progress → Complete; the names can't be
    // changed through the API, but fall back on the order to be safe.
    const complete = groups.find((g) => /complete/i.test(g.name)) ?? groups[groups.length - 1];
    property.options = options.map((o) => o.name);
    property.completeOptions = options
      .filter((o) => o.id !== undefined && complete?.option_ids?.includes(o.id))
      .map((o) => o.name);
  }
  if (raw.type === 'relation' && raw.relation?.data_source_id) {
    property.relatedDataSourceId = raw.relation.data_source_id;
  }
  return property;
}

export function toSummary(raw: RawDataSource): DataSourceSummary {
  return {
    id: raw.id,
    title: (raw.title ?? []).map((t) => t.plain_text ?? '').join('') || '(無題)',
    properties: Object.entries(raw.properties ?? {}).map(([name, p]) => toProperty(name, p)),
  };
}

/** Check the token and return the workspace name (null if Notion omits it). */
export async function fetchWorkspaceName(client: NotionClient): Promise<string | null> {
  const me = await client.getMe<{ bot?: { workspace_name?: string | null } }>();
  return me.bot?.workspace_name ?? null;
}

async function searchAll<T>(client: NotionClient, type: 'page' | 'data_source'): Promise<T[]> {
  const all: T[] = [];
  let startCursor: string | undefined;
  for (let i = 0; i < MAX_SEARCH_PAGES; i++) {
    const page = await client.search<T>(type, { startCursor });
    all.push(...(page.results ?? []));
    if (!page.has_more || !page.next_cursor) break;
    startCursor = page.next_cursor;
  }
  return all;
}

export async function listDataSources(client: NotionClient): Promise<DataSourceSummary[]> {
  return (await searchAll<RawDataSource>(client, 'data_source')).map(toSummary);
}

export async function getDataSourceSummary(
  client: NotionClient,
  dataSourceId: string,
): Promise<DataSourceSummary> {
  return toSummary(await client.getDataSource<RawDataSource>(dataSourceId));
}

export type SharedPage = { id: string; title: string };

type RawPage = NotionPage & { parent?: { type?: string }; in_trash?: boolean };

/** Ordinary pages (not database rows) that can hold new databases. */
export async function listSharedPages(client: NotionClient): Promise<SharedPage[]> {
  const pages = await searchAll<RawPage>(client, 'page');
  return pages
    .filter((page) => !page.in_trash && !/database|data_source/.test(page.parent?.type ?? ''))
    .map((page) => ({ id: page.id, title: readTitle(page) || '(無題)' }));
}
