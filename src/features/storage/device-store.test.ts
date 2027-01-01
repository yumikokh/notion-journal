import { beforeEach, describe, expect, it } from '@jest/globals';

import { parseBody } from '@/features/today/post';
import { memoryDevice } from '@/testing/memory-device';

import { DeviceStore } from './device-store';

const DATE = '2026-06-10';
const WEEK = { start: '2026-06-08', end: '2026-06-14' };
const post = (text: string, feeling: '(^^)' | '(TT)' | null = null) => ({
  time: '10:00',
  feeling,
  text,
});
const once = (id: string) => ({ id, isRetry: false });

let memory: Awaited<ReturnType<typeof memoryDevice>>;
let device: DeviceStore;
beforeEach(async () => {
  memory = await memoryDevice();
  device = memory.device;
});

it('starts empty, with the default habits', async () => {
  expect(await device.readDay(DATE)).toMatchObject({ notionPageId: null, bodyMarkdown: '' });
  expect(await device.readEarliestDate()).toBeNull();
  expect(await device.readHabits()).toEqual(['運動', '読書', '早寝']);
});

it('keeps everything when it is opened again', async () => {
  await device.appendPost(DATE, post('a'), once('1'));
  await device.saveHabits(['散歩']);
  const again = await DeviceStore.open(memory.db, memory.photos);
  expect(await again.readPosts(DATE)).toHaveLength(1);
  expect(await again.readHabits()).toEqual(['散歩']);
});

it('has everything that was written ready to search', async () => {
  await device.updateDay(DATE, { diary: 'いい日', feeling: '(^^)' });
  await device.appendPost(DATE, post('散歩'), once('a'));
  await device.appendPost(DATE, post('昼寝'), once('b'));
  await device.appendPost('2026-06-11', post('雨'), once('c'));
  await device.saveReflection(WEEK, { good: '走れた', nextGoal: '早寝' }, '穏やかな週');
  const { texts, complete } = await device.readTexts();
  expect(complete).toBe(true);
  expect(texts).toEqual([
    { kind: 'day', date: DATE, feeling: '(^^)', text: 'いい日\n散歩\n昼寝' },
    { kind: 'day', date: '2026-06-11', feeling: null, text: '雨' },
    { kind: 'week', date: WEEK.start, feeling: null, text: '走れた\n早寝\n穏やかな週' },
  ]);
});

describe('posts', () => {
  it('reads back exactly what was written, in order', async () => {
    const tricky = '1行目\n**11:00** <br> \\ (^^)';
    await device.appendPost(DATE, post(tricky, '(TT)'), once('1'));
    await device.appendPost(DATE, post('次'), once('2'));
    const day = await device.readDay(DATE);
    expect(day.storedPosts).toEqual([
      { id: '1', ...post(tricky, '(TT)') },
      { id: '2', ...post('次') },
    ]);
    expect(parseBody(day.bodyMarkdown).posts).toHaveLength(2);
  });

  it('stores a repeated delivery once', async () => {
    await device.appendPost(DATE, post('a'), once('1'));
    await device.appendPost(DATE, post('a'), once('1'));
    await device.appendPost(DATE, post('a'), once('2')); // written twice on purpose
    expect(await device.readPosts(DATE)).toHaveLength(2);
  });

  it('corrects a post in place', async () => {
    await device.appendPost(DATE, post('a'), once('1'));
    await device.appendPost(DATE, post('b'), once('2'));
    await device.updatePost('1', 'A');
    expect((await device.readPosts(DATE)).map((p) => p.text)).toEqual(['A', 'b']);
  });

  it("takes the day's mood back to the latest one left", async () => {
    await device.appendPost(DATE, post('a', '(^^)'), once('1'));
    await device.appendPost(DATE, post('b', '(TT)'), once('2'));
    await device.updateDay(DATE, { feeling: '(TT)' });
    await device.deletePost(DATE, '2');
    expect(await device.readDay(DATE)).toMatchObject({ feeling: '(^^)' });
  });

  it('removes a day with its last post, unless something else is there', async () => {
    await device.appendPost(DATE, post('a'), once('1'));
    await device.deletePost(DATE, '1');
    expect(await device.readEntries(DATE, DATE)).toEqual([]);

    await device.appendPost(DATE, post('a'), once('2'));
    await device.updateDay(DATE, { habits: { 運動: true } });
    await device.deletePost(DATE, '2');
    expect(await device.readEntries(DATE, DATE)).toMatchObject([{ habits: { 運動: true } }]);
  });
});

it('changes only the patched fields of a day', async () => {
  await device.updateDay(DATE, { feeling: '(^^)', diary: '朝', habits: { 運動: true } });
  await device.updateDay(DATE, { diary: '夜', habits: { 読書: true } });
  expect(await device.readEntries('2026-06-01', '2026-06-30')).toMatchObject([
    { date: DATE, feeling: '(^^)', diary: '夜', habits: { 運動: true, 読書: true } },
  ]);
  expect(await device.readEntries('2026-07-01', '2026-07-31')).toEqual([]);
  expect(await device.readEarliestDate()).toBe(DATE);
});

it('undoes a write that fails halfway, and carries on after it', async () => {
  const run = memory.db.runAsync;
  memory.db.runAsync = async (sql, params) => {
    if (sql.includes('habit_checks')) throw new Error('disk full');
    return run(sql, params);
  };
  const broken = device.updateDay(DATE, { diary: 'x', habits: { 運動: true } });
  await expect(broken).rejects.toThrow('disk full');
  memory.db.runAsync = run;
  expect(await device.readEntries(DATE, DATE)).toEqual([]);
  await device.updateDay(DATE, { diary: 'y' });
  expect(await device.readDay(DATE)).toMatchObject({ diary: 'y' });
});

it('replaces and removes a photo together with its file', async () => {
  const photo = (byte: number) => ({
    bytes: Uint8Array.of(byte),
    filename: 'a.jpg',
    mimeType: 'image/jpeg',
  });
  await device.setCover(DATE, photo(1));
  await new Promise((resolve) => setTimeout(resolve, 2));
  await device.setCover(DATE, photo(2));
  expect([...memory.photos.files.values()]).toEqual([Uint8Array.of(2)]);
  expect((await device.readDay(DATE)).coverUrl).toMatch(/^file:.*2026-06-10-\d+\.jpg$/);
  await device.removeCover({ date: DATE });
  expect(memory.photos.files.size).toBe(0);
  expect((await device.readDay(DATE)).coverUrl).toBeNull();
});

it('merges reflection saves and keeps the summary unless there is a new one', async () => {
  await device.saveReflection(WEEK, { good: '歩いた' }, 'まとめ');
  await device.saveReflection(WEEK, { problem: '夜更かし' }, '');
  expect(await device.readReflection(WEEK)).toMatchObject({
    good: '歩いた',
    problem: '夜更かし',
    bodyMarkdown: 'まとめ',
  });
  await device.saveReflection(WEEK, {}, '新しいまとめ');
  expect((await device.readReflection(WEEK))?.bodyMarkdown).toBe('新しいまとめ');
  expect(await device.readReflectionDates()).toEqual([WEEK.start]);
});
