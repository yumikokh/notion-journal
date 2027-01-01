import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { NotionMapping } from '@/features/notion/mapping-config';
import type { Database } from '@/features/storage/device-store';
import { journalFixture, onDate, written } from '@/testing/journal-fixture';
import { memoryDatabase } from '@/testing/memory-device';

import { dayPage, readSearchBody, searchSources, sourceKeys } from './notion-pages';
import { TextIndex, type RefreshOptions } from './text-index';

let fixture: ReturnType<typeof journalFixture>;
let mapping: NotionMapping;
let db: Database;
let index: TextIndex;

beforeEach(async () => {
  fixture = journalFixture();
  mapping = { daily: fixture.daily, reflection: fixture.reflection };
  db = memoryDatabase();
  index = await TextIndex.open(db);
});

const addDay = (date: string, diary: string, body: string[] = []) =>
  fixture.notion.addPage(
    fixture.daily.dataSourceId,
    { Date: onDate(date), Diary: written(diary), Feeling: { select: { name: '(^^)' } } },
    { body },
  );
const addWeek = (date: string, type = 'Weekly') =>
  fixture.notion.addPage(
    fixture.reflection.dataSourceId,
    { Date: onDate(date), Type: { select: { name: type } }, よかったこと: written('走れた') },
    { body: ['## サマリー', '穏やかな週'] },
  );
/** `count` days up to the end of 2026, each with a post that says which one it is. */
function addDays(count: number): void {
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(Date.UTC(2026, 11, 31 - i)).toISOString().slice(0, 10);
    addDay(date, `まとめ${date}`, [`**10:00** 投稿${date}`]);
  }
}
const refresh = (options: Partial<RefreshOptions> = {}) =>
  index.refresh({
    sources: searchSources(fixture.client, mapping),
    readBody: (id) => readSearchBody(fixture.client, id),
    days: 30,
    paceMs: 0,
    ...options,
  });
const read = () => index.read(sourceKeys(mapping));
/** What is kept, as `date: text`. */
const kept = async () =>
  (await read()).texts.map(({ date, text }) => `${date}: ${text.replace(/\n/g, ' / ')}`).sort();
const withPosts = async () => (await read()).texts.filter(({ text }) => text.includes('投稿')).length;
/** Requests to Notion since the last call: queries, and bodies read. */
function asked(): { queries: number; bodies: number } {
  const paths = fixture.notion.requests.map(({ path }) => path);
  fixture.notion.requests.length = 0;
  return {
    queries: paths.filter((path) => path.endsWith('/query')).length,
    bodies: paths.filter((path) => path.endsWith('/markdown')).length,
  };
}
/** Look for words in Notion, as the store does. */
async function find(...words: string[]): Promise<void> {
  for (const source of searchSources(fixture.client, mapping)) {
    await index.writer().list((await source.find(words)).pages);
  }
}

describe('the texts on this device', () => {
  it('hold the diary, the posts and the rest of a day', async () => {
    addDay('2026-06-10', 'いい日', ['**10:32** (^^) 散歩した', '## メモ', '牛乳']);
    await refresh();
    expect(await read()).toEqual({
      texts: [
        { kind: 'day', date: '2026-06-10', feeling: '(^^)', text: 'いい日\n散歩した\nメモ\n牛乳' },
      ],
      complete: true,
      unreadUpTo: null,
    });
  });

  it('hold weekly reflections under their Monday, and no others', async () => {
    addWeek('2026-06-14');
    addWeek('2026-06-30', 'Monthly');
    await refresh();
    expect((await read()).texts).toEqual([
      { kind: 'week', date: '2026-06-08', feeling: null, text: '走れた\nサマリー\n穏やかな週' },
    ]);
  });

  it('are those of the page the app shows when a date has several', async () => {
    addDay('2026-06-10', '先');
    addDay('2026-06-10', '後');
    await refresh();
    expect(await kept()).toEqual(['2026-06-10: 先']);
    await find('後');
    expect(await kept()).toEqual(['2026-06-10: 先']);
  });
});

describe('years of days', () => {
  beforeEach(() => addDays(1_100));

  it('take a limited number of requests the first time', async () => {
    await refresh();
    expect(asked()).toEqual({ queries: 2, bodies: 30 });
    expect(await read()).toMatchObject({ complete: false, unreadUpTo: '2026-12-01' });
  });

  it('are found by what is in their columns, with one request a database', async () => {
    await refresh();
    asked();
    await find('まとめ2024-05');
    expect(asked()).toEqual({ queries: 2, bodies: 0 });
    expect((await kept()).filter((text) => text.startsWith('2024-05'))).toHaveLength(31);
    // That says nothing about how far the posts have been read.
    expect(await read()).toMatchObject({ complete: false, unreadUpTo: '2026-12-01' });
  });

  it('get read further back each time, until nothing is left', async () => {
    await refresh();
    await refresh({ days: 100 });
    expect(await withPosts()).toBe(130);
    expect(await read()).toMatchObject({ unreadUpTo: '2026-08-23' });
    for (let i = 0; i < 10; i++) await refresh({ days: 100 });
    expect(await withPosts()).toBe(1_100);
    expect(await read()).toMatchObject({ complete: true, unreadUpTo: null });

    asked();
    await refresh({ days: 100 });
    expect(asked()).toEqual({ queries: 2, bodies: 0 });
  });

  it('are not all read again when something changes on every page', async () => {
    await refresh({ days: 100 });
    for (const id of fixture.notion.pagesOf(fixture.daily.dataSourceId).map((page) => page.id)) {
      await fixture.client.updatePage(id, { properties: { Output: { checkbox: true } } });
    }
    asked();
    await refresh();
    expect(asked().bodies).toBe(30);
    // The others can still be found by what was read before.
    expect(await withPosts()).toBe(100);
    expect(await read()).toMatchObject({ unreadUpTo: '2026-09-22' });
  });

  it('tell how far reading has come', async () => {
    const onProgress = jest.fn<NonNullable<RefreshOptions['onProgress']>>();
    await refresh({ onProgress });
    expect(onProgress).toHaveBeenCalledTimes(10);
    expect(onProgress).toHaveBeenLastCalledWith({ done: 30, total: 30 });
  });

  it('keep what was read when the connection is lost, and go on from there', async () => {
    let reads = 0;
    const cut = refresh({
      readBody: async (id) => {
        if (++reads > 6) throw new Error('offline');
        return readSearchBody(fixture.client, id);
      },
    });
    await expect(cut).rejects.toThrow('offline');
    expect(await withPosts()).toBe(6);
    expect(await read()).toMatchObject({ complete: false, unreadUpTo: '2026-12-25' });
    asked();
    await refresh();
    expect(asked().bodies).toBe(30);
    expect(await withPosts()).toBe(36);
  });

  it('are read by one refresh at a time', async () => {
    await Promise.all([refresh(), refresh()]);
    expect(asked().bodies).toBe(60);
    expect(await withPosts()).toBe(60);
  });
});

describe('catching up', () => {
  it('reads again only what changed', async () => {
    const id = addDay('2026-06-10', '朝');
    addDay('2026-06-11', '翌日');
    await refresh();
    expect(asked().bodies).toBe(2);
    await refresh();
    expect(asked().bodies).toBe(0);

    await fixture.client.updatePage(id, { properties: { Diary: written('夜') } });
    addDay('2026-06-12', '新しい日');
    await refresh();
    expect(asked().bodies).toBe(2);
    expect(await kept()).toEqual(['2026-06-10: 夜', '2026-06-11: 翌日', '2026-06-12: 新しい日']);
  });

  it('reads a page again that was changed within the last minutes', async () => {
    addDay('2026-06-10', '朝');
    const edited = Date.UTC(2026, 0, 1);
    await refresh({ now: edited });
    asked();
    await refresh({ now: edited + 86_400_000 });
    expect(asked().bodies).toBe(1);
    await refresh({ now: edited + 86_400_000 });
    expect(asked().bodies).toBe(0);
  });

  it('asks for nothing that another screen has read in the meantime', async () => {
    const id = addDay('2026-06-10', '朝');
    await refresh();
    await fixture.client.updatePage(id, { properties: { Diary: written('夜') } });
    const page = dayPage(await fixture.client.getPage(id), fixture.daily)!;
    await index.writer().page(page, '**21:00** 開いた日の投稿');
    asked();
    await refresh();
    expect(asked().bodies).toBe(0);
    expect(await kept()).toEqual(['2026-06-10: 夜 / 開いた日の投稿']);
  });

  it('drops pages that are gone or have lost their date', async () => {
    const deleted = addDay('2026-06-10', '朝');
    const undated = addDay('2026-06-11', '翌日');
    addDay('2026-06-12', '残る');
    await refresh();
    await fixture.client.updatePage(undated, { properties: { Date: { date: null } } });
    await refresh();
    expect(await kept()).toEqual(['2026-06-10: 朝', '2026-06-12: 残る']);

    // Notion doesn't list deleted pages as changed. Opening the day tells.
    await fixture.client.updatePage(deleted, { in_trash: true });
    await index.writer().removeDate(sourceKeys(mapping)[0], '2026-06-10');
    expect(await kept()).toEqual(['2026-06-12: 残る']);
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
    expect(await read()).toEqual({ texts: [], complete: false, unreadUpTo: null });
    await refresh();
    expect((await read()).texts).toMatchObject([{ text: '' }]);
  });

  it('leaves nothing behind when everything is dropped during a refresh', async () => {
    addDays(10);
    const write = index.writer();
    await refresh({
      readBody: async () => {
        await index.clear();
        return 'まだ届いた本文';
      },
    });
    await write.list((await searchSources(fixture.client, mapping)[0].before(null, 10)).pages);
    expect(await kept()).toEqual([]);
    expect((await read()).complete).toBe(false);
  });
});

describe('opening it again', () => {
  it('finds everything as it was', async () => {
    addDay('2026-06-10', '朝');
    await refresh();
    index = await TextIndex.open(db);
    expect(await kept()).toEqual(['2026-06-10: 朝']);
    expect((await read()).complete).toBe(true);
  });

  it('keeps what the first version has read', async () => {
    addDays(50);
    const [source] = sourceKeys(mapping);
    db = memoryDatabase();
    await db.execAsync(`
      CREATE TABLE pages (id TEXT PRIMARY KEY NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL,
        date TEXT NOT NULL, feeling TEXT, edited TEXT NOT NULL, text TEXT NOT NULL);
      PRAGMA user_version = 1;
    `);
    const { pages } = await searchSources(fixture.client, mapping)[0].before(null, 100);
    for (const [i, page] of pages.entries()) {
      // One that was being read when the app was closed never arrived.
      if (i === 48) continue;
      await db.runAsync('INSERT INTO pages VALUES (?, ?, ?, ?, ?, ?, ?)', [
        page.id,
        source,
        'day',
        page.date,
        null,
        // The newest had changed just before it was read.
        i === 0 ? '' : page.edited,
        `まとめ${page.date}\n投稿${page.date}`,
      ]);
    }
    index = await TextIndex.open(db);
    asked();
    await refresh();
    // The newest, the one that is missing, and the last few.
    expect(asked().bodies).toBeLessThanOrEqual(6);
    expect((await read()).complete).toBe(true);
    const texts = await kept();
    expect(texts).toHaveLength(50);
    expect(texts[1]).toBe('2026-11-13: まとめ2026-11-13 / 投稿2026-11-13');
    expect(texts[0]).toBe('2026-11-12: まとめ2026-11-12 / 投稿2026-11-12');
    expect(texts[49]).toBe('2026-12-31: まとめ2026-12-31 / 投稿2026-12-31');
  });
});
