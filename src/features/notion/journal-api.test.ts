import { beforeEach, describe, expect, it } from '@jest/globals';

import { journalFixture, onDate, written } from '@/testing/journal-fixture';

import {
  appendPost,
  fetchBodies,
  fetchDay,
  fetchEarliestDate,
  fetchEntries,
  forgetKnownPages,
  removeCover,
  setDayCover,
  updateDay,
} from './journal-api';

const DATE = '2026-06-10';
const post = { time: '10:32', feeling: '(^^)' as const, text: 'いい天気' };
const once = { checkExisting: false };

beforeEach(forgetKnownPages);

describe('appendPost', () => {
  it('creates the page for a new day and adds the post to it', async () => {
    const { notion, client, daily } = journalFixture();
    const pageId = await appendPost(client, daily, DATE, post, once);
    const [page] = notion.pagesOf(daily.dataSourceId);
    expect(page).toMatchObject({ id: pageId, properties: { Date: onDate(DATE) } });
    expect(notion.bodyOf(pageId)).toBe('**10:32** (^^) いい天気');
  });

  it('puts posts made at the same moment on one page', async () => {
    const { notion, client, daily } = journalFixture();
    await Promise.all([
      appendPost(client, daily, DATE, post, once),
      appendPost(client, daily, DATE, { ...post, text: '二つめ' }, once),
    ]);
    expect(notion.pagesOf(daily.dataSourceId)).toHaveLength(1);
  });

  it('leaves everything already on the page alone', async () => {
    const { notion, client, daily } = journalFixture();
    const pageId = notion.addPage(
      daily.dataSourceId,
      { Date: onDate(DATE) },
      { body: ['## メモ', 'Notionで書いた文章'] },
    );
    await appendPost(client, daily, DATE, post, once);
    expect(notion.bodyOf(pageId)).toBe('## メモ\nNotionで書いた文章\n**10:32** (^^) いい天気');
    expect(notion.writes().map(({ method, path }) => `${method} ${path}`)).toEqual([
      `PATCH /blocks/${pageId}/children`,
    ]);
  });

  it('does not repeat a post whose reply got lost', async () => {
    const { notion, client, daily } = journalFixture();
    const pageId = notion.addPage(daily.dataSourceId, { Date: onDate(DATE) });
    await fetchDay(client, daily, DATE);
    const tricky = { ...post, text: '1行目\n2行目 *強調* [x]' };

    notion.nextReplies.push('lose-reply');
    await expect(appendPost(client, daily, DATE, tricky, once)).rejects.toThrow();
    await appendPost(client, daily, DATE, tricky, { checkExisting: true });
    expect(notion.pages.get(pageId)?.body).toHaveLength(1);
  });

  it('starts a new page when the remembered one was deleted in Notion', async () => {
    const { notion, client, daily } = journalFixture();
    const first = await appendPost(client, daily, DATE, post, once);
    notion.pages.get(first)!.inTrash = true;
    const second = await appendPost(client, daily, DATE, post, once);
    expect(second).not.toBe(first);
    expect(notion.bodyOf(second)).toContain('いい天気');
  });
});

describe('updateDay', () => {
  it('writes only what changed', async () => {
    const { notion, client, daily } = journalFixture();
    const pageId = notion.addPage(daily.dataSourceId, {
      Date: onDate(DATE),
      Diary: written('そのまま'),
      Output: { checkbox: true },
    });
    await updateDay(client, daily, DATE, { habits: { exercise: true } });
    expect(notion.writes()).toEqual([
      {
        method: 'PATCH',
        path: `/pages/${pageId}`,
        body: { properties: { Exercise: { checkbox: true } } },
      },
    ]);
  });
});

describe('fetchDay', () => {
  it('is null for a day without a page', async () => {
    const { client, daily } = journalFixture();
    expect(await fetchDay(client, daily, DATE)).toBeNull();
  });

  it('notices that the page was moved to another date', async () => {
    const { notion, client, daily } = journalFixture();
    const pageId = notion.addPage(daily.dataSourceId, { Date: onDate(DATE) });
    expect((await fetchDay(client, daily, DATE))?.page.id).toBe(pageId);
    notion.pages.get(pageId)!.properties.Date = onDate('2026-06-11');
    expect(await fetchDay(client, daily, DATE)).toBeNull();
  });
});

describe('fetchEntries', () => {
  it('returns the range in order, last day with a time included', async () => {
    const { notion, client, daily } = journalFixture();
    for (const date of ['2026-06-30T21:00:00+09:00', '2026-07-01', '2026-06-01', '2026-05-31']) {
      notion.addPage(daily.dataSourceId, { Date: onDate(date) });
    }
    const entries = await fetchEntries(client, daily, '2026-06-01', '2026-06-30');
    expect(entries.map((e) => e.date)).toEqual(['2026-06-01', '2026-06-30']);
  });

  it('keeps the older page when a day has two', async () => {
    const { notion, client, daily } = journalFixture();
    const older = notion.addPage(daily.dataSourceId, { Date: onDate(DATE) });
    notion.addPage(daily.dataSourceId, { Date: onDate(DATE) });
    const entries = await fetchEntries(client, daily, DATE, DATE);
    expect(entries.map((e) => e.pageId)).toEqual([older]);
  });
});

it('finds the oldest entry, ignoring pages without a date', async () => {
  const { notion, client, daily } = journalFixture();
  expect(await fetchEarliestDate(client, daily)).toBeNull();
  notion.addPage(daily.dataSourceId);
  notion.addPage(daily.dataSourceId, { Date: onDate('2025-03-04') });
  notion.addPage(daily.dataSourceId, { Date: onDate('2025-01-02') });
  expect(await fetchEarliestDate(client, daily)).toBe('2025-01-02');
});

it('reads page bodies by date', async () => {
  const { notion, client, daily } = journalFixture();
  const entries = ['a', 'b', 'c', 'd'].map((text, i) => ({
    date: `2026-06-0${i + 1}`,
    pageId: notion.addPage(daily.dataSourceId, {}, { body: [text] }),
  }));
  expect(await fetchBodies(client, entries)).toEqual({
    '2026-06-01': 'a',
    '2026-06-02': 'b',
    '2026-06-03': 'c',
    '2026-06-04': 'd',
  });
});

it('uploads a photo as the cover and takes it off again', async () => {
  const { notion, client, daily } = journalFixture();
  const file = { bytes: new Uint8Array([1]), filename: 'c.jpg', mimeType: 'image/jpeg' };
  const pageId = await setDayCover(client, daily, DATE, file);
  expect(notion.pages.get(pageId)?.cover).toMatchObject({ type: 'file_upload' });
  await removeCover(client, pageId);
  expect(notion.pages.get(pageId)?.cover).toBeNull();
});
