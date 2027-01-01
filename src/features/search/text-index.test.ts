import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { NotionMapping } from '@/features/notion/mapping-config';
import type { Database } from '@/features/storage/device-store';
import { journalFixture, onDate, written } from '@/testing/journal-fixture';
import { memoryDatabase } from '@/testing/memory-device';

import { listSearchPages, readSearchBody, searchSources } from './notion-pages';
import { TextIndex } from './text-index';

let fixture: ReturnType<typeof journalFixture>;
let mapping: NotionMapping;
let db: Database;
let index: TextIndex;
const onProgress = jest.fn();

beforeEach(async () => {
  fixture = journalFixture();
  mapping = { daily: fixture.daily, reflection: fixture.reflection };
  db = memoryDatabase();
  index = await TextIndex.open(db);
  onProgress.mockClear();
});

const addDay = (date: string, diary: string, body: string[] = []) =>
  fixture.notion.addPage(
    fixture.daily.dataSourceId,
    { Date: onDate(date), Diary: written(diary), Feeling: { select: { name: '(^^)' } } },
    { body },
  );
const refresh = (options: { now?: number } = {}) =>
  index.refresh({
    list: () => listSearchPages(fixture.client, mapping),
    readBody: (id) => readSearchBody(fixture.client, id),
    onProgress,
    ...options,
  });
/** What is kept, as `date: text`. */
const kept = async () =>
  (await index.read(searchSources(mapping)))
    .map(({ date, text }) => `${date}: ${text.replace(/\n/g, ' / ')}`)
    .sort();
/** Bodies read from Notion since the last call. */
function bodiesRead(): number {
  const count = fixture.notion.requests.filter(({ path }) => path.endsWith('/markdown')).length;
  fixture.notion.requests.length = 0;
  return count;
}

describe('the copy of the texts in Notion', () => {
  it('holds the diary, the posts and the rest of every day', async () => {
    addDay('2026-06-10', 'いい日', ['**10:32** (^^) 散歩した', '## メモ', '牛乳']);
    addDay('2020-01-01', '昔');
    await refresh();
    expect(await index.read(searchSources(mapping))).toEqual(
      expect.arrayContaining([
        { kind: 'day', date: '2026-06-10', feeling: '(^^)', text: 'いい日\n散歩した\nメモ\n牛乳' },
      ]),
    );
    expect(await kept()).toHaveLength(2);
  });

  it('holds weekly reflections under their Monday, and no others', async () => {
    const add = (type: string, date: string) =>
      fixture.notion.addPage(
        fixture.reflection.dataSourceId,
        { Date: onDate(date), Type: { select: { name: type } }, よかったこと: written('走れた') },
        { body: ['## サマリー', '穏やかな週'] },
      );
    add('Weekly', '2026-06-14');
    add('Monthly', '2026-06-30');
    await refresh();
    expect(await index.read(searchSources(mapping))).toEqual([
      { kind: 'week', date: '2026-06-08', feeling: null, text: '走れた\nサマリー\n穏やかな週' },
    ]);
  });

  it('keeps the page the app shows when a date has several', async () => {
    addDay('2026-06-10', '先');
    addDay('2026-06-10', '後');
    await refresh();
    expect(await kept()).toEqual(['2026-06-10: 先']);
  });

  it('goes past the first thousand days', async () => {
    for (let i = 0; i < 1005; i++) {
      addDay(new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10), `${i}`);
    }
    await refresh();
    expect(await kept()).toHaveLength(1005);
    expect(onProgress).toHaveBeenLastCalledWith({ done: 1005, total: 1005 });
  });
});

describe('catching up', () => {
  it('reads again only what changed', async () => {
    const id = addDay('2026-06-10', '朝');
    addDay('2026-06-11', '翌日');
    await refresh();
    expect(bodiesRead()).toBe(2);
    await refresh();
    expect(bodiesRead()).toBe(0);

    await fixture.client.updatePage(id, { properties: { Diary: written('夜') } });
    await refresh();
    expect(bodiesRead()).toBe(1);
    expect(await kept()).toEqual(['2026-06-10: 夜', '2026-06-11: 翌日']);
  });

  it('reads a page again that was changed within the last minutes', async () => {
    addDay('2026-06-10', '朝');
    const edited = Date.UTC(2026, 0, 1);
    await refresh({ now: edited });
    bodiesRead();
    await refresh({ now: edited + 86_400_000 });
    expect(bodiesRead()).toBe(1);
    await refresh({ now: edited + 86_400_000 });
    expect(bodiesRead()).toBe(0);
  });

  it('drops pages that are gone', async () => {
    const id = addDay('2026-06-10', '朝');
    addDay('2026-06-11', '翌日');
    await refresh();
    await fixture.client.updatePage(id, { in_trash: true });
    await refresh();
    expect(await kept()).toEqual(['2026-06-11: 翌日']);
  });

  it('keeps what it has read when the connection is lost, and goes on from there', async () => {
    for (let day = 10; day < 20; day++) addDay(`2026-06-${day}`, `${day}`);
    let reads = 0;
    const cut = index.refresh({
      list: () => listSearchPages(fixture.client, mapping),
      readBody: async (id) => {
        if (++reads > 6) throw new Error('offline');
        return readSearchBody(fixture.client, id);
      },
      onProgress,
    });
    await expect(cut).rejects.toThrow('offline');
    // The newest days come first.
    expect(await kept()).toEqual([14, 15, 16, 17, 18, 19].map((day) => `2026-06-${day}: ${day}`));
    bodiesRead();
    await refresh();
    expect(bodiesRead()).toBe(4);
    expect(await kept()).toHaveLength(10);
  });
});

describe('another source', () => {
  it('is not mixed up with the one before', async () => {
    addDay('2026-06-10', '朝');
    await refresh();
    mapping = {
      ...mapping,
      daily: { ...fixture.daily, properties: { ...fixture.daily.properties, diary: 'Tracked' } },
    };
    expect(await kept()).toEqual([]);
    await refresh();
    expect(await index.read(searchSources(mapping))).toMatchObject([{ text: '' }]);
  });

  it('leaves nothing behind when everything is dropped during a refresh', async () => {
    for (let day = 10; day < 20; day++) addDay(`2026-06-${day}`, `${day}`);
    await index.refresh({
      list: () => listSearchPages(fixture.client, mapping),
      readBody: async () => {
        await index.clear();
        return 'まだ届いた本文';
      },
      onProgress,
    });
    expect(await kept()).toEqual([]);
  });

  it('survives being opened again', async () => {
    addDay('2026-06-10', '朝');
    await refresh();
    index = await TextIndex.open(db);
    expect(await kept()).toEqual(['2026-06-10: 朝']);
  });
});
