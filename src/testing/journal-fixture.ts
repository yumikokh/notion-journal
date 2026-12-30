import { NotionClient } from '@/features/notion/client';
import type { DailyMapping, ReflectionMapping } from '@/features/notion/mapping-config';

import { FakeNotion } from './fake-notion';

/** A workspace shaped like a real journal, with its mapping and a client. */
export function journalFixture() {
  const notion = new FakeNotion();
  const tasksId = notion.addSource('Tasks', {
    Task: { type: 'title' },
    Status: {
      type: 'status',
      status: {
        options: [
          { id: 'a', name: 'Inbox' },
          { id: 'b', name: 'Done' },
          { id: 'c', name: 'Stale' },
        ],
        groups: [
          { name: 'To-do', option_ids: ['a'] },
          { name: 'In progress', option_ids: [] },
          { name: 'Complete', option_ids: ['b', 'c'] },
        ],
      },
    },
  });
  const dailyId = notion.addSource('2026/Daily', {
    Title: { type: 'title' },
    Date: { type: 'date' },
    Feeling: { type: 'select', select: { options: [{ name: '(^^)' }, { name: '(TT)' }] } },
    Diary: { type: 'rich_text' },
    Tracked: { type: 'rich_text' },
    Output: { type: 'checkbox' },
    Exercise: { type: 'checkbox' },
    Tasks: { type: 'relation', relation: { data_source_id: tasksId } },
  });
  const reflectionId = notion.addSource('Reflection', {
    Name: { type: 'title' },
    Date: { type: 'date' },
    Type: { type: 'select', select: { options: [{ name: 'Weekly' }, { name: 'Monthly' }] } },
    よかったこと: { type: 'rich_text' },
    よくなかったこと: { type: 'rich_text' },
    トライできること: { type: 'rich_text' },
    次の具体目標: { type: 'rich_text' },
  });

  const daily: DailyMapping = {
    dataSourceId: dailyId,
    dataSourceName: '2026/Daily',
    properties: {
      date: 'Date',
      feeling: 'Feeling',
      diary: 'Diary',
      tasks: 'Tasks',
      habits: ['Output', 'Exercise'],
    },
    tasksDataSourceId: tasksId,
  };
  const reflection: ReflectionMapping = {
    dataSourceId: reflectionId,
    dataSourceName: 'Reflection',
    properties: {
      date: 'Date',
      type: 'Type',
      good: 'よかったこと',
      problem: 'よくなかったこと',
      tryNext: 'トライできること',
      nextGoal: '次の具体目標',
    },
    weeklyType: 'Weekly',
  };
  const client = new NotionClient({
    token: notion.token,
    fetch: notion.fetch,
    baseUrl: 'https://notion.test/v1',
    sleep: async () => {},
  });
  return { notion, client, daily, reflection, tasksId };
}

export const onDate = (start: string) => ({ date: { start } });
export const written = (content: string) => ({ rich_text: [{ text: { content } }] });
