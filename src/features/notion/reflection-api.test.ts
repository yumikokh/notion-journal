import { describe, expect, it } from '@jest/globals';

import { journalFixture, onDate, written } from '@/testing/journal-fixture';

import { fetchReflectionDates, fetchWeeklyReflection, saveWeeklyReflection } from './reflection-api';

const WEEK = { start: '2026-06-08', end: '2026-06-14' };

describe('saveWeeklyReflection', () => {
  it('creates a weekly page on the Sunday, then updates that same page', async () => {
    const { notion, client, reflection } = journalFixture();
    const first = await saveWeeklyReflection(client, reflection, WEEK, { good: '歩いた' }, '');
    const second = await saveWeeklyReflection(client, reflection, WEEK, { tryNext: '早寝' }, '');
    expect(second).toBe(first);
    expect(notion.pagesOf(reflection.dataSourceId)).toHaveLength(1);
    expect(notion.pages.get(first)?.properties).toMatchObject({
      Date: onDate('2026-06-14'),
      Type: { select: { name: 'Weekly' } },
      よかったこと: written('歩いた'),
      トライできること: written('早寝'),
    });
  });

  it('never replaces a body that is already there', async () => {
    const { notion, client, reflection } = journalFixture();
    const pageId = notion.addPage(
      reflection.dataSourceId,
      { Date: onDate('2026-06-14'), Type: { select: { name: 'Weekly' } } },
      { body: ['自分で書いたまとめ'] },
    );
    await saveWeeklyReflection(client, reflection, WEEK, {}, 'AIのまとめ');
    expect(notion.bodyOf(pageId)).toBe('自分で書いたまとめ');
    expect(notion.writes()).toEqual([]);
  });

  it('writes the summary under a heading on an empty page', async () => {
    const { notion, client, reflection } = journalFixture();
    const pageId = await saveWeeklyReflection(client, reflection, WEEK, {}, '静かな週。\n\nよく寝た。');
    expect(notion.bodyOf(pageId)).toBe('## サマリー\n静かな週。\nよく寝た。');
  });

  it('works on a database without a type column', async () => {
    const { notion, client, reflection } = journalFixture();
    delete notion.sources.get(reflection.dataSourceId)!.properties.Type;
    const untyped = { ...reflection, properties: { ...reflection.properties, type: null } };
    await saveWeeklyReflection(client, untyped, WEEK, { good: '歩いた' }, '');
    expect(await fetchWeeklyReflection(client, untyped, WEEK)).toMatchObject({ good: '歩いた' });
  });
});

describe('reading', () => {
  it('ignores monthly pages that fall in the week', async () => {
    const { notion, client, reflection } = journalFixture();
    notion.addPage(reflection.dataSourceId, {
      Date: onDate('2026-06-10'),
      Type: { select: { name: 'Monthly' } },
    });
    expect(await fetchWeeklyReflection(client, reflection, WEEK)).toBeNull();
    expect(await fetchReflectionDates(client, reflection)).toEqual([]);
  });

  it('reads what somebody else wrote straight into Notion', async () => {
    const { notion, client, reflection } = journalFixture();
    notion.addPage(
      reflection.dataSourceId,
      {
        Date: onDate('2026-06-12'),
        Type: { select: { name: 'Weekly' } },
        次の具体目標: written('週3回歩く'),
      },
      { body: ['本文'] },
    );
    expect(await fetchWeeklyReflection(client, reflection, WEEK)).toMatchObject({
      nextGoal: '週3回歩く',
      good: '',
      bodyMarkdown: '本文',
      weekStart: WEEK.start,
    });
    expect(await fetchReflectionDates(client, reflection)).toEqual(['2026-06-12']);
  });
});
