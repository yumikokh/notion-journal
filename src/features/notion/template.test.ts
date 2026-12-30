import { beforeEach, expect, it } from '@jest/globals';

import { journalFixture } from '@/testing/journal-fixture';

import { appendPost, fetchDay, forgetKnownPages, updateDay } from './journal-api';
import { suggestMapping } from './mapping-config';
import { fetchWeeklyReflection, saveWeeklyReflection } from './reflection-api';
import { createTemplate } from './template';
import { listDataSources, listSharedPages } from './workspace-api';

beforeEach(forgetKnownPages);

it('creates databases the app can use right away', async () => {
  const { notion, client } = journalFixture();
  const parent = notion.addPage(null, {}, { title: 'くらし' });
  const { daily, reflection } = await createTemplate(client, parent);
  if (!daily || !reflection) throw new Error('template is incomplete');

  await appendPost(
    client,
    daily,
    '2026-06-10',
    { time: '09:00', feeling: '(^^)', text: 'はじめて' },
    { checkExisting: false },
  );
  await updateDay(client, daily, '2026-06-10', {
    feeling: '(^^)',
    diary: 'よい日',
    habits: Object.fromEntries(daily.properties.habits.map((name) => [name, true])),
  });
  expect((await fetchDay(client, daily, '2026-06-10'))?.bodyMarkdown).toContain('はじめて');

  const week = { start: '2026-06-08', end: '2026-06-14' };
  const fields = { good: 'a', problem: 'b', tryNext: 'c', nextGoal: 'd' };
  await saveWeeklyReflection(client, reflection, week, fields, '');
  expect(await fetchWeeklyReflection(client, reflection, week)).toMatchObject(fields);
});

it('is recognized again when the app is set up anew', async () => {
  const { notion, client } = journalFixture();
  notion.sources.clear();
  const created = await createTemplate(client, notion.addPage(null));
  expect(suggestMapping(await listDataSources(client))).toEqual(created);
});

it('offers ordinary pages as a place for it, not database rows', async () => {
  const { notion, client, daily } = journalFixture();
  const page = notion.addPage(null, {}, { title: 'くらし' });
  notion.addPage(daily.dataSourceId);
  expect(await listSharedPages(client)).toEqual([{ id: page, title: 'くらし' }]);
});
