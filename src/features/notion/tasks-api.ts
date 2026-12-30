/**
 * The tasks linked to a day. Read only: Nikki shows what got done that day
 * and leaves creating and completing tasks to wherever they are managed.
 */

import { NotionApiError, type NotionClient } from './client';
import { readTitle } from './mapping';
import type { DataSourceProperty, DataSourceSummary } from './mapping-config';
import type { NotionPage } from './types';
import { getDataSourceSummary } from './workspace-api';

export type DayTask = { id: string; title: string };

/** Upper bound on tasks looked up at once (a busy week). */
const MAX_TASKS = 100;
/** Up to this many, fetching the tasks one by one is the cheapest way. */
const FEW_TASKS = 3;
const CONCURRENCY = 3;
const DONE_NAME = /^(done|complete[d]?|finished)$|完了|済/i;

/** How a finished task is recognized in the user's task database. */
export type DoneRule =
  | { type: 'status'; property: string; names: string[] }
  | { type: 'checkbox'; property: string };

/**
 * Work out what "done" means from the schema. Notion's "complete" group can
 * also hold options for tasks that were given up on (e.g. Stale), so when
 * any option in the group is actually named done, only those count.
 */
export function doneRuleOf(properties: DataSourceProperty[]): DoneRule | null {
  const status = properties.find((p) => p.type === 'status' && p.completeOptions?.length);
  if (status) {
    const complete = status.completeOptions ?? [];
    const named = complete.filter((name) => DONE_NAME.test(name));
    return { type: 'status', property: status.name, names: named.length > 0 ? named : complete };
  }
  const checkbox = properties.find((p) => p.type === 'checkbox');
  return checkbox ? { type: 'checkbox', property: checkbox.name } : null;
}

export function isDone(page: NotionPage, rule: DoneRule): boolean {
  const prop = page.properties[rule.property];
  if (rule.type === 'checkbox') return prop?.type === 'checkbox' && prop.checkbox;
  return prop?.type === 'status' && prop.status !== null && rule.names.includes(prop.status.name);
}

/**
 * Titles of the finished tasks among `taskIds`. A task the connection can't
 * see (or that was deleted) is skipped rather than failing the whole list.
 */
export async function fetchDoneTasks(
  client: NotionClient,
  tasksDataSourceId: string,
  taskIds: string[],
): Promise<DayTask[]> {
  if (taskIds.length === 0) return [];
  let schema: DataSourceSummary;
  try {
    schema = await getDataSourceSummary(client, tasksDataSourceId);
  } catch (err) {
    if (isNotVisible(err)) return [];
    throw err;
  }
  const rule = doneRuleOf(schema.properties);
  if (!rule) return [];

  const ids = [...new Set(taskIds)].slice(0, MAX_TASKS);
  // Most of the tasks being asked about were finished recently, so one query
  // usually answers for nearly all of them; only the rest are looked up singly.
  const found = new Map<string, NotionPage>();
  if (ids.length > FEW_TASKS) {
    const recent = await client.queryDataSource<NotionPage>(tasksDataSourceId, {
      filter: doneFilter(rule),
      sorts: [{ timestamp: 'last_edited_time', direction: 'descending' }],
    });
    for (const page of recent.results ?? []) found.set(page.id, page);
  }
  const missing = ids.filter((id) => !found.has(id));
  for (let i = 0; i < missing.length; i += CONCURRENCY) {
    const pages = await Promise.all(
      missing.slice(i, i + CONCURRENCY).map((id) => getVisiblePage(client, id)),
    );
    for (const page of pages) if (page && isDone(page, rule)) found.set(page.id, page);
  }
  return ids.flatMap((id) => {
    const page = found.get(id);
    return page ? [{ id, title: readTitle(page) || '(無題)' }] : [];
  });
}

function doneFilter(rule: DoneRule): unknown {
  return rule.type === 'checkbox'
    ? { property: rule.property, checkbox: { equals: true } }
    : { or: rule.names.map((name) => ({ property: rule.property, status: { equals: name } })) };
}

async function getVisiblePage(client: NotionClient, id: string): Promise<NotionPage | null> {
  try {
    return await client.getPage<NotionPage>(id);
  } catch (err) {
    if (isNotVisible(err)) return null;
    throw err;
  }
}

function isNotVisible(err: unknown): boolean {
  return err instanceof NotionApiError && (err.status === 404 || err.status === 403);
}
