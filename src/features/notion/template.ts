/**
 * Creates Nikki's databases inside a page the user picked: tasks, the daily
 * journal, and weekly reflections, linked to each other — the same shape
 * the app reads, so nothing needs to be mapped by hand afterwards.
 */

import { FEELINGS, FEELING_NOTION_COLORS } from '@/features/journal/feelings';

import type { NotionClient } from './client';
import type { NotionMapping } from './mapping-config';

/** What a new journal tracks, in Notion and on the device alike. */
export const DEFAULT_HABITS = ['運動', '読書', '早寝'];

const TITLE = '名前';

const COLUMNS = {
  date: '日付',
  feeling: '気分',
  diary: '日記',
  tasks: 'タスク',
  type: '種類',
  good: 'よかったこと',
  problem: 'よくなかったこと',
  tryNext: 'トライできること',
  nextGoal: '次の具体目標',
} as const;

const WEEKLY = 'Weekly';

type CreatedDatabase = { id: string; data_sources?: { id: string }[] };

async function createDatabase(
  client: NotionClient,
  parentPageId: string,
  title: string,
  emoji: string,
  properties: Record<string, unknown>,
): Promise<{ id: string; name: string }> {
  const created = await client.createDatabase<CreatedDatabase>({
    parent: { type: 'page_id', page_id: parentPageId },
    title: [{ type: 'text', text: { content: title } }],
    icon: { type: 'emoji', emoji },
    initial_data_source: { properties },
  });
  const id = created.data_sources?.[0]?.id;
  if (!id) throw new Error(`Notion created "${title}" without a data source`);
  return { id, name: title };
}

/** Names the journal's own columns take, so no habit can have them. */
export const RESERVED_COLUMNS: string[] = [TITLE, ...Object.values(COLUMNS)];

/** Create the three databases and return the mapping that points at them. */
export async function createTemplate(
  client: NotionClient,
  parentPageId: string,
  habits: string[] = DEFAULT_HABITS,
): Promise<NotionMapping> {
  const tasks = await createDatabase(client, parentPageId, 'タスク', '✅', {
    [TITLE]: { title: {} },
    ステータス: { status: {} },
    期限: { date: {} },
  });

  const daily = await createDatabase(client, parentPageId, '日記', '📖', {
    [TITLE]: { title: {} },
    [COLUMNS.date]: { date: {} },
    [COLUMNS.feeling]: {
      select: { options: FEELINGS.map((name) => ({ name, color: FEELING_NOTION_COLORS[name] })) },
    },
    [COLUMNS.diary]: { rich_text: {} },
    ...Object.fromEntries(habits.map((name) => [name, { checkbox: {} }])),
    [COLUMNS.tasks]: {
      relation: { data_source_id: tasks.id, type: 'dual_property', dual_property: {} },
    },
  });

  const reflection = await createDatabase(client, parentPageId, 'ふりかえり', '↩️', {
    [TITLE]: { title: {} },
    [COLUMNS.date]: { date: {} },
    [COLUMNS.type]: {
      select: {
        options: [
          { name: WEEKLY, color: 'blue' },
          { name: 'Monthly', color: 'purple' },
        ],
      },
    },
    [COLUMNS.good]: { rich_text: {} },
    [COLUMNS.problem]: { rich_text: {} },
    [COLUMNS.tryNext]: { rich_text: {} },
    [COLUMNS.nextGoal]: { rich_text: {} },
    [COLUMNS.diary]: {
      relation: { data_source_id: daily.id, type: 'dual_property', dual_property: {} },
    },
  });

  return {
    daily: {
      dataSourceId: daily.id,
      dataSourceName: daily.name,
      properties: {
        date: COLUMNS.date,
        feeling: COLUMNS.feeling,
        diary: COLUMNS.diary,
        tasks: COLUMNS.tasks,
        habits,
      },
      tasksDataSourceId: tasks.id,
    },
    reflection: {
      dataSourceId: reflection.id,
      dataSourceName: reflection.name,
      properties: {
        date: COLUMNS.date,
        type: COLUMNS.type,
        good: COLUMNS.good,
        problem: COLUMNS.problem,
        tryNext: COLUMNS.tryNext,
        nextGoal: COLUMNS.nextGoal,
      },
      weeklyType: WEEKLY,
    },
  };
}
