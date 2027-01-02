/**
 * Fills in the diary of every day that is due. It only ever writes where the
 * diary is empty or still holds its own summary: what the user wrote,
 * changed or cleared is theirs.
 */

import { loadAiAvailability, loadStyleForAi } from '@/features/ai/generate';
import { buildDayCalendarContext } from '@/features/calendar/calendar-context';
import { readDayEvents } from '@/features/calendar/use-day-events';
import { summarizeDay } from '@/features/journal/summarize-day';
import { dayText, mergeDay, type DayView } from '@/features/journal/use-day';
import { describeError } from '@/features/notion/describe-error';
import { loadNotionMapping } from '@/features/notion/mapping-config';
import { loadCredentials } from '@/features/notion/token-store';
import { outbox } from '@/features/outbox/instance';
import { loadCustomPrompt } from '@/features/settings/prompt-storage';
import { currentStore } from '@/features/storage/current-store';
import { loadJournalHome } from '@/features/storage/home';
import { featuresOf } from '@/features/storage/journal-features';
import { isHopeless, needsUser } from '@/lib/ai-error';

import { dueDates } from './due-days';
import {
  isSettled,
  loadSummaryLog,
  saveSummaryLog,
  type SummaryLog,
  type SummaryRecord,
} from './log';
import { summaryProblem } from './problem';
import { loadAutoSummarySettings, type AutoSummarySettings } from './settings';

const NOTHING_YET: Omit<SummaryRecord, 'checkedAt'> = {
  source: '',
  diary: '',
  writtenAt: null,
  missingEvents: false,
};

/** Days that are due and not yet done for good, latest first. */
export function pendingDates(settings: AutoSummarySettings, log: SummaryLog): string[] {
  return dueDates(settings, new Date()).filter((date) => !isSettled(log[date], date));
}

let running: Promise<boolean> | null = null;

/** False when something was left undone that a later run may manage. */
export function runAutoSummary(): Promise<boolean> {
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}

async function run(): Promise<boolean> {
  const settings = await loadAutoSummarySettings();
  if (!settings.enabled) return true;
  const log = await loadSummaryLog();
  const dates = pendingDates(settings, log);
  if (dates.length === 0) return true;

  const [home, mapping] = await Promise.all([loadJournalHome(), loadNotionMapping()]);
  if (!featuresOf(home, mapping).diary) return true;
  if ((await loadAiAvailability()) !== 'available') return false;

  try {
    // Fails when the Keychain is locked. Better here than in the outbox, which
    // would take it for Notion refusing what is waiting there.
    if (home === 'notion') await loadCredentials();
    // Unsent posts are part of the day; this also waits until they are loaded.
    await outbox.flush();
    for (const date of dates) {
      log[date] = await summarizeDate(date, log[date]);
      await saveSummaryLog(log);
      // The app may be suspended as soon as this is over, so see it off.
      await outbox.flush();
    }
    await summaryProblem.save(null);
    return true;
  } catch (error) {
    // No connection, a locked Keychain or a busy model: the other days would
    // fail the same way.
    if (needsUser(error)) await summaryProblem.save(describeError(error));
    return false;
  }
}

async function readDay(date: string): Promise<DayView> {
  const stored = await (await currentStore()).readDay(date);
  return mergeDay(date, stored, outbox.getState().operations);
}

async function summarizeDate(
  date: string,
  previous: SummaryRecord | undefined,
): Promise<SummaryRecord> {
  const record = { ...NOTHING_YET, ...previous, checkedAt: new Date().toISOString() };
  const isOurs = (day: DayView) => day.entry.diary.trim() === record.diary;

  const day = await readDay(date);
  const source = dayText(day);
  const changed = source !== record.source;
  if (!isOurs(day) || source === '' || (!changed && !record.missingEvents)) return record;

  const events = await readDayEvents(date).catch(() => null);
  const missingEvents = events === null;
  if (!changed && !events?.length) return { ...record, missingEvents };

  let diary: string;
  try {
    diary = await summarizeDay(source, {
      calendarContext: buildDayCalendarContext(events ?? []),
      style: await loadStyleForAi(),
      instructions: await loadCustomPrompt(),
    });
  } catch (error) {
    if (!isHopeless(error)) throw error;
    // Wait until there is something new in the text.
    return { ...record, source, missingEvents: false };
  }

  // Writing a summary takes a moment, in which the user may have written one.
  if (!isOurs(await readDay(date))) return record;
  await outbox.patchDay(date, { diary });
  return { ...record, source, diary, missingEvents, writtenAt: new Date().toISOString() };
}
