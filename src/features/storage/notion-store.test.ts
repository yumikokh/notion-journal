import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { resetNotionMappingCache, saveNotionMapping } from '@/features/notion/mapping-config';
import { TextIndex } from '@/features/search/text-index';
import { journalFixture, onDate, written } from '@/testing/journal-fixture';
import { memoryDatabase } from '@/testing/memory-device';

import { notionStore } from './notion-store';

let mockFixture: ReturnType<typeof journalFixture>;
const mockOpenIndex = jest.fn<() => Promise<TextIndex>>();
jest.mock('./device-db', () => ({ openTextIndex: () => mockOpenIndex() }));
jest.mock('@/features/notion/session', () => ({
  withDaily: (run: (...args: unknown[]) => unknown) => run(mockFixture.client, mockFixture.daily),
  withReflection: (run: (...args: unknown[]) => unknown) =>
    run(mockFixture.client, mockFixture.reflection),
}));

beforeEach(async () => {
  mockFixture = journalFixture();
  resetNotionMappingCache();
  await saveNotionMapping({ daily: mockFixture.daily, reflection: mockFixture.reflection });
  const index = await TextIndex.open(memoryDatabase());
  mockOpenIndex.mockResolvedValue(index);
});

const addDay = (date: string, diary: string, body: string[] = []) =>
  mockFixture.notion.addPage(
    mockFixture.daily.dataSourceId,
    { Date: onDate(date), Diary: written(diary) },
    { body },
  );
const known = async () => (await notionStore.readTexts()).texts.map(({ date }) => date).sort();

describe('searching in Notion', () => {
  it('goes through many results a hundred at a time, newest first', async () => {
    for (let i = 0; i < 150; i++) {
      addDay(new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10), '京都');
    }
    mockFixture.notion.addPage(mockFixture.reflection.dataSourceId, {
      Date: onDate('2020-01-05'),
      Type: { select: { name: 'Weekly' } },
      次の具体目標: written('京都へ行く'),
    });
    const next = await notionStore.findTexts(['京都'], null);
    expect(next).not.toBeNull();
    expect(await known()).toHaveLength(101);
    expect((await known())[1]).toBe('2020-02-20');

    mockFixture.notion.requests.length = 0;
    expect(await notionStore.findTexts(['京都'], next)).toBeNull();
    expect(await known()).toHaveLength(151);
    // The reflections were through with the first call.
    expect(mockFixture.notion.requests).toHaveLength(1);
  });

  it('wants every word, in any spelling', async () => {
    addDay('2026-06-10', 'カフェで Notion を整理');
    addDay('2026-06-11', 'カフェで読書');
    await notionStore.findTexts(['かふぇ', 'ｎｏｔｉｏｎ'], null);
    expect(await known()).toEqual(['2026-06-10']);
  });
});

describe('opening a day', () => {
  it('makes its posts searchable without another request', async () => {
    addDay('2026-06-10', 'いい日', ['**10:32** 散歩した']);
    await notionStore.readDay('2026-06-10');
    expect((await notionStore.readTexts()).texts).toMatchObject([{ text: 'いい日\n散歩した' }]);
  });

  it('removes what has been deleted in Notion', async () => {
    const id = addDay('2026-06-10', '京都');
    await notionStore.findTexts(['京都'], null);
    await mockFixture.client.updatePage(id, { in_trash: true });
    await notionStore.readDay('2026-06-10');
    expect(await known()).toEqual([]);
  });

  it('works even when the search does not', async () => {
    mockOpenIndex.mockRejectedValue(new Error('disk full'));
    addDay('2026-06-10', 'いい日');
    expect(await notionStore.readDay('2026-06-10')).toMatchObject({ diary: 'いい日' });
  });
});
