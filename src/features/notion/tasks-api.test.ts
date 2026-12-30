import { describe, expect, it } from '@jest/globals';

import { journalFixture } from '@/testing/journal-fixture';

import { doneRuleOf, fetchDoneTasks } from './tasks-api';

describe('doneRuleOf', () => {
  it('leaves out given-up tasks when an option is actually named done', () => {
    expect(
      doneRuleOf([{ name: 'Status', type: 'status', completeOptions: ['Done', 'Stale'] }]),
    ).toEqual({ type: 'status', property: 'Status', names: ['Done'] });
  });

  it('takes the whole group when none is', () => {
    expect(
      doneRuleOf([{ name: '状態', type: 'status', completeOptions: ['おわり', '見送り'] }]),
    ).toEqual({ type: 'status', property: '状態', names: ['おわり', '見送り'] });
  });

  it('falls back to a checkbox, or gives up', () => {
    expect(doneRuleOf([{ name: '済', type: 'checkbox' }])).toEqual({
      type: 'checkbox',
      property: '済',
    });
    expect(doneRuleOf([{ name: '名前', type: 'title' }])).toBeNull();
  });
});

describe('fetchDoneTasks', () => {
  const fixtureWithTasks = () => {
    const fixture = journalFixture();
    const add = (title: string, status: string) =>
      fixture.notion.addPage(fixture.tasksId, { Status: { status: { name: status } } }, { title });
    return { ...fixture, add };
  };

  it('keeps the finished ones, in the order they are linked', async () => {
    const { client, tasksId, add } = fixtureWithTasks();
    const [a, b, c] = [add('A', 'Done'), add('B', 'Inbox'), add('C', 'Done')];
    expect(await fetchDoneTasks(client, tasksId, [c, b, a])).toEqual([
      { id: c, title: 'C' },
      { id: a, title: 'A' },
    ]);
  });

  it('answers for many tasks without a request each', async () => {
    const { notion, client, tasksId, add } = fixtureWithTasks();
    const ids = Array.from({ length: 30 }, (_, i) => add(`T${i}`, i % 10 === 0 ? 'Inbox' : 'Done'));
    expect(await fetchDoneTasks(client, tasksId, ids)).toHaveLength(27);
    // Schema, one query, and the three that weren't in it.
    expect(notion.requests).toHaveLength(5);
  });

  it('skips tasks the connection cannot see', async () => {
    const { client, tasksId, add } = fixtureWithTasks();
    const done = add('A', 'Done');
    expect(await fetchDoneTasks(client, tasksId, ['gone', done])).toEqual([{ id: done, title: 'A' }]);
    expect(await fetchDoneTasks(client, 'not-shared', [done])).toEqual([]);
  });

  it('asks nothing when no task is linked', async () => {
    const { notion, client, tasksId } = fixtureWithTasks();
    expect(await fetchDoneTasks(client, tasksId, [])).toEqual([]);
    expect(notion.requests).toEqual([]);
  });
});
