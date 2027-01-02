/**
 * What was done for each of the last few days. It is how a run tells its own
 * summary from the user's words, and a finished day from one to look at again.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { nextDateKey, parseDateKey } from '@/lib/date';

import { DAYS_BACK } from './due-days';

const KEY = 'nikki.auto_summary_log';

export type SummaryRecord = {
  /** The day's text the last summary was made from; '' when none was tried. */
  source: string;
  /** The summary as written to the day; '' when there is none. */
  diary: string;
  /** ISO 8601; null when there is no summary. */
  writtenAt: string | null;
  /** The calendar is connected but couldn't be read, so its events are missing. */
  missingEvents: boolean;
  /** ISO 8601 */
  checkedAt: string;
};

export type SummaryLog = Record<string, SummaryRecord>;

export async function loadSummaryLog(): Promise<SummaryLog> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as SummaryLog;
  } catch {
    return {};
  }
}

export async function saveSummaryLog(log: SummaryLog): Promise<void> {
  const recent = Object.entries(log).sort(([a], [b]) => b.localeCompare(a));
  await AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries(recent.slice(0, DAYS_BACK))));
}

/** Looked at after the day was over, with everything at hand: nothing left to do. */
export function isSettled(record: SummaryRecord | undefined, date: string): boolean {
  if (!record || record.missingEvents) return false;
  return new Date(record.checkedAt) >= parseDateKey(nextDateKey(date));
}

export function lastSummary(log: SummaryLog): { date: string; writtenAt: string } | null {
  const [latest] = Object.entries(log)
    .flatMap(([date, { writtenAt }]) => (writtenAt ? [{ date, writtenAt }] : []))
    .sort((a, b) => b.writtenAt.localeCompare(a.writtenAt));
  return latest ?? null;
}
