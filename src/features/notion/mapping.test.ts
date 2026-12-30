import { describe, expect, it } from '@jest/globals';

import { journalFixture } from '@/testing/journal-fixture';

import {
  chunkText,
  dayPatchToProperties,
  emptySnapshot,
  extractCoverUrl,
  pageToMonthEntry,
  pageToSnapshot,
  readTitle,
} from './mapping';
import type { NotionPage } from './types';

const { daily } = journalFixture();
const DATE = '2026-05-24';

const page: NotionPage = {
  id: 'page-1',
  icon: { type: 'emoji', emoji: '🌱' },
  cover: { type: 'external', external: { url: 'https://example.com/a.jpg' } },
  properties: {
    Title: { type: 'title', title: [{ plain_text: '日曜' }] },
    Date: { type: 'date', date: { start: `${DATE}T08:00:00+09:00` } },
    Feeling: { type: 'select', select: { name: '(^^)', color: 'green' } },
    Diary: { type: 'rich_text', rich_text: [{ plain_text: '朝' }, { plain_text: 'ジョギング' }] },
    Output: { type: 'checkbox', checkbox: false },
    Exercise: { type: 'checkbox', checkbox: true },
    Tasks: { type: 'relation', relation: [{ id: 't1' }, { id: 't2' }] },
  },
};

describe('pageToSnapshot', () => {
  it('reads the mapped columns', () => {
    expect(pageToSnapshot(page, '本文', DATE, daily)).toEqual({
      notionPageId: 'page-1',
      date: DATE,
      feeling: '(^^)',
      feelingColor: 'green',
      icon: { type: 'emoji', emoji: '🌱' },
      diary: '朝ジョギング',
      habits: { output: false, exercise: true },
      taskIds: ['t1', 't2'],
      bodyMarkdown: '本文',
      coverUrl: 'https://example.com/a.jpg',
    });
  });

  it('is empty for columns that are not mapped or no longer exist', () => {
    const nothing = {
      ...daily,
      properties: { date: 'Date', feeling: null, diary: 'Renamed', tasks: null, habits: ['Gone'] },
    };
    expect(pageToSnapshot(page, '', DATE, nothing)).toMatchObject({
      feeling: null,
      feelingColor: null,
      diary: '',
      habits: {},
      taskIds: [],
    });
  });

  it('ignores moods the app does not know, color included', () => {
    const odd = { ...page, properties: { Feeling: { type: 'select', select: { name: '元気', color: 'red' } } } };
    expect(pageToSnapshot(odd as NotionPage, '', DATE, daily)).toMatchObject({
      feeling: null,
      feelingColor: null,
    });
  });
});

describe('pageToMonthEntry', () => {
  it('drops the time of day from the date', () => {
    expect(pageToMonthEntry(page, daily)?.date).toBe(DATE);
  });

  it('is null without a date', () => {
    expect(pageToMonthEntry({ id: 'x', properties: {} }, daily)).toBeNull();
  });
});

it('finds covers however they were attached', () => {
  expect(extractCoverUrl({ type: 'file', file: { url: 'https://f' } })).toBe('https://f');
  expect(extractCoverUrl({ type: 'file_upload', file_upload: { id: 'u' } })).toBeNull();
  expect(extractCoverUrl(null)).toBeNull();
});

it('reads the title whatever its column is called', () => {
  expect(readTitle(page)).toBe('日曜');
});

it('starts an unwritten day empty', () => {
  expect(emptySnapshot(DATE)).toMatchObject({ notionPageId: null, date: DATE, habits: {} });
});

describe('dayPatchToProperties', () => {
  it('writes only the fields in the patch', () => {
    expect(dayPatchToProperties({ feeling: '(TT)', habits: { exercise: false } }, daily)).toEqual({
      Feeling: { select: { name: '(TT)' } },
      Exercise: { checkbox: false },
    });
  });

  it('can clear a mood and a diary', () => {
    expect(dayPatchToProperties({ feeling: null, diary: '' }, daily)).toEqual({
      Feeling: { select: null },
      Diary: { rich_text: [] },
    });
  });

  it('leaves out fields the user has no column for', () => {
    const bare = {
      ...daily,
      properties: { date: 'Date', feeling: null, diary: null, tasks: null, habits: [] },
    };
    const patch = { feeling: '(^^)' as const, diary: 'x', habits: { output: true } };
    expect(dayPatchToProperties(patch, bare)).toEqual({});
  });
});

describe('chunkText', () => {
  it('stays within the limit of a Notion text item', () => {
    const chunks = chunkText('あ'.repeat(4500));
    expect(chunks.map((c) => c.length)).toEqual([2000, 2000, 500]);
  });

  it('does not cut an emoji in half', () => {
    const text = `${'a'.repeat(1999)}😀b`;
    expect(chunkText(text)).toEqual(['a'.repeat(1999), '😀b']);
  });
});
