/**
 * Copies the on-device journal into the connected Notion databases.
 *
 * It can be stopped and repeated at any point: only what Notion doesn't have
 * yet is added, and nothing already written there is replaced. The copy on
 * the device is left as it is.
 */

import type { NotionClient } from '@/features/notion/client';
import {
  appendMissingPosts,
  fetchDay,
  setDayCover,
  updateDay,
} from '@/features/notion/journal-api';
import { emptySnapshot, pageToSnapshot, type DayPatch } from '@/features/notion/mapping';
import { habitsOf, type DailyMapping, type NotionMapping } from '@/features/notion/mapping-config';
import { fetchWeeklyReflection, saveWeeklyReflection } from '@/features/notion/reflection-api';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import { getWeekRange } from '@/features/reflect/week-range';
import {
  REFLECTION_FIELD_KEYS,
  REFLECTION_FIELD_LABELS,
  type ReflectionFields,
  type WeeklyReflection,
} from '@/features/reflect/weekly-reflection';
import { parseDateKey } from '@/lib/date';

import type { DeviceStore } from './device-store';

export type DeviceJournal = { days: MonthEntry[]; reflections: WeeklyReflection[] };

/** Everything on the device, for the move and for the export. */
export async function readDeviceJournal(device: DeviceStore): Promise<DeviceJournal> {
  const reflections: WeeklyReflection[] = [];
  for (const date of await device.readReflectionDates()) {
    const reflection = await device.readReflection(getWeekRange(parseDateKey(date)));
    if (reflection) reflections.push(reflection);
  }
  return { days: await device.readEntries('0000-01-01', '9999-12-31'), reflections };
}

/** What was written but has no column to go to, in words for the screen. */
export function withoutPlace({ days, reflections }: DeviceJournal, mapping: NotionMapping): string[] {
  const missing: string[] = [];
  const columns = mapping.daily?.properties;
  if (!columns?.feeling && days.some((day) => day.feeling)) missing.push('その日の気分');
  if (!columns?.diary && days.some((day) => day.diary.trim() !== '')) missing.push('1日の要約');

  const mapped = new Set(habitsOf(mapping.daily).map((habit) => habit.key));
  const checked = new Set(
    days.flatMap((day) => Object.keys(day.habits).filter((key) => day.habits[key])),
  );
  for (const key of checked) if (!mapped.has(key)) missing.push(`習慣「${key}」`);

  if (!mapping.reflection) {
    if (reflections.length > 0) missing.push('週のふりかえり');
    return missing;
  }
  for (const key of REFLECTION_FIELD_KEYS) {
    if (!mapping.reflection.properties[key] && reflections.some((r) => r[key].trim() !== '')) {
      missing.push(`ふりかえりの「${REFLECTION_FIELD_LABELS[key]}」`);
    }
  }
  return missing;
}

/** The day-level fields Notion is still missing. */
export function missingFields(local: MonthEntry, notion: TodayEntrySnapshot): DayPatch {
  const patch: DayPatch = {};
  const feeling = local.feeling as DayPatch['feeling'];
  if (feeling && !notion.feeling) patch.feeling = feeling;
  if (local.diary.trim() !== '' && notion.diary.trim() === '') patch.diary = local.diary;
  // An unchecked box is no information, so only checks are carried over.
  const checked = Object.keys(local.habits).filter((key) => local.habits[key] && !notion.habits[key]);
  if (checked.length > 0) patch.habits = Object.fromEntries(checked.map((key) => [key, true]));
  return patch;
}

async function moveDay(
  device: DeviceStore,
  client: NotionClient,
  daily: DailyMapping,
  local: MonthEntry,
): Promise<void> {
  const { date } = local;
  const page = await fetchDay(client, daily, date);
  const existing = page
    ? pageToSnapshot(page.page, page.bodyMarkdown, date, daily)
    : emptySnapshot(date);

  await appendMissingPosts(client, daily, date, await device.readPosts(date));
  const patch = missingFields(local, existing);
  if (Object.keys(patch).length > 0) await updateDay(client, daily, date, patch);
  if (local.coverUrl && !existing.coverUrl) {
    const bytes = await device.readCover(date);
    if (bytes) {
      const photo = { bytes, filename: `cover-${date}.jpg`, mimeType: 'image/jpeg' };
      await setDayCover(client, daily, date, photo);
    }
  }
}

export async function moveToNotion(args: {
  device: DeviceStore;
  client: NotionClient;
  mapping: NotionMapping;
  onProgress: (done: number, total: number) => void;
}): Promise<void> {
  const { device, client, mapping, onProgress } = args;
  const { daily, reflection } = mapping;
  if (!daily) throw new Error('No daily database chosen');
  const journal = await readDeviceJournal(device);
  const reflections = reflection ? journal.reflections : [];
  const total = journal.days.length + reflections.length;
  let done = 0;
  onProgress(done, total);

  for (const day of journal.days) {
    await moveDay(device, client, daily, day);
    onProgress(++done, total);
  }
  for (const local of reflections) {
    if (!reflection) break;
    const range = { start: local.weekStart, end: local.weekEnd };
    const existing = await fetchWeeklyReflection(client, reflection, range);
    const fields: Partial<ReflectionFields> = {};
    for (const key of REFLECTION_FIELD_KEYS) {
      if (local[key].trim() !== '' && !existing?.[key].trim()) fields[key] = local[key];
    }
    await saveWeeklyReflection(client, reflection, range, fields, local.bodyMarkdown);
    onProgress(++done, total);
  }
}
