import { beforeEach, expect, it } from '@jest/globals';

import { fetchDay, forgetKnownPages } from '@/features/notion/journal-api';
import { pageToSnapshot } from '@/features/notion/mapping';
import { fetchWeeklyReflection } from '@/features/notion/reflection-api';
import { createTemplate } from '@/features/notion/template';
import { parseBody } from '@/features/today/post';
import { journalFixture, onDate, written } from '@/testing/journal-fixture';
import { memoryDevice } from '@/testing/memory-device';

import type { DeviceStore } from './device-store';
import { journalToMarkdown } from './export-markdown';
import { moveToNotion, readDeviceJournal, withoutPlace } from './move-to-notion';

const DATE = '2026-06-10';
const WEEK = { start: '2026-06-08', end: '2026-06-14' };

let device: DeviceStore;
let fixture: ReturnType<typeof journalFixture>;
beforeEach(async () => {
  forgetKnownPages();
  fixture = journalFixture();
  device = (await memoryDevice()).device;
  await device.appendPost(DATE, { time: '09:00', feeling: '(^^)', text: '朝\n散歩' }, { id: '1' });
  await device.appendPost(DATE, { time: '21:00', feeling: null, text: '夜' }, { id: '2' });
  await device.updateDay(DATE, { feeling: '(^^)', diary: 'いい日', habits: { exercise: true } });
  await device.saveReflection(WEEK, { good: '歩いた', problem: '夜更かし' }, 'まとめ');
});

const move = (onProgress = (_done: number, _total: number) => {}) =>
  moveToNotion({
    device,
    client: fixture.client,
    mapping: { daily: fixture.daily, reflection: fixture.reflection },
    onProgress,
  });

async function inNotion() {
  const day = await fetchDay(fixture.client, fixture.daily, DATE);
  if (!day) throw new Error('no page');
  return pageToSnapshot(day.page, day.bodyMarkdown, DATE, fixture.daily);
}

it('copies days and reflections', async () => {
  const progress: string[] = [];
  await move((done, total) => progress.push(`${done}/${total}`));
  const day = await inNotion();
  expect(day).toMatchObject({ feeling: '(^^)', diary: 'いい日' });
  expect(day.habits.exercise).toBe(true);
  expect(parseBody(day.bodyMarkdown).posts).toEqual([
    { time: '09:00', feeling: '(^^)', text: '朝\n散歩' },
    { time: '21:00', feeling: null, text: '夜' },
  ]);
  expect(await fetchWeeklyReflection(fixture.client, fixture.reflection, WEEK)).toMatchObject({
    good: '歩いた',
    problem: '夜更かし',
    bodyMarkdown: expect.stringContaining('まとめ'),
  });
  expect(progress).toEqual(['0/2', '1/2', '2/2']);
});

it('adds nothing when repeated', async () => {
  await move();
  const before = await inNotion();
  const pages = fixture.notion.pages.size;
  await move();
  expect(await inNotion()).toEqual(before);
  expect(fixture.notion.pages.size).toBe(pages);
});

it('picks up where it stopped, whichever reply got lost', async () => {
  await move();
  const requests = fixture.notion.requests.length;
  for (let lostAt = 0; lostAt < requests; lostAt++) {
    forgetKnownPages();
    fixture = journalFixture();
    const { notion } = fixture;
    const real = notion.handle.bind(notion);
    let count = 0;
    notion.handle = (request) => {
      const reply = real(request);
      // It reached Notion, but the app never hears about it.
      if (count++ === lostAt) throw new TypeError('The network connection was lost');
      return reply;
    };
    await move().catch(() => undefined);
    await move();
    expect(notion.pagesOf(fixture.daily.dataSourceId)).toHaveLength(1);
    expect(notion.pagesOf(fixture.reflection.dataSourceId)).toHaveLength(1);
    const day = await inNotion();
    expect(day).toMatchObject({ feeling: '(^^)', diary: 'いい日' });
    expect(parseBody(day.bodyMarkdown).posts).toHaveLength(2);
  }
});

it('leaves what is already in Notion alone', async () => {
  fixture.notion.addPage(
    fixture.daily.dataSourceId,
    { Date: onDate(DATE), Diary: written('Notionで書いた') },
    { body: ['メモ'] },
  );
  await move();
  const day = await inNotion();
  expect(day.diary).toBe('Notionで書いた');
  expect(day.feeling).toBe('(^^)');
  expect(parseBody(day.bodyMarkdown)).toMatchObject({ rest: 'メモ', posts: [{}, {}] });
});

it('says what has no place in the chosen databases', async () => {
  await device.updateDay(DATE, { habits: { 散歩: true, 読書: false } });
  const journal = await readDeviceJournal(device);
  const { daily, reflection } = fixture;
  expect(withoutPlace(journal, { daily, reflection })).toEqual(['習慣「散歩」']);
  const bare = {
    ...daily,
    properties: { ...daily.properties, feeling: null, diary: null, habits: ['Exercise', '散歩'] },
  };
  expect(withoutPlace(journal, { daily: bare, reflection: null })).toEqual([
    'その日の気分',
    '1日の要約',
    '週のふりかえり',
  ]);
});

it('fits a template made with the same habits completely', async () => {
  await device.updateDay(DATE, { habits: { exercise: false, 散歩: true } });
  await device.saveHabits(['散歩']);
  const parent = fixture.notion.addPage(null);
  const mapping = await createTemplate(fixture.client, parent, await device.readHabits());
  expect(withoutPlace(await readDeviceJournal(device), mapping)).toEqual([]);
});

it('exports everything as readable text', async () => {
  expect(await journalToMarkdown(device)).toBe(`# Nikki

## 日記

### 2026-06-10 (^^)

いい日

習慣: exercise

- 09:00 (^^) 朝
  散歩
- 21:00 夜

## ふりかえり

### 2026-06-08 〜 2026-06-14

まとめ

**よかったこと**

歩いた

**よくなかったこと**

夜更かし
`);
});
