/** Which days are due for a summary, and when the next one will be. */

import { addDays, nextDateKey, parseDateKey, toDateKey } from '@/lib/date';

import type { AutoSummarySettings } from './settings';

/** How far back missed days are made up for, counting today. */
export const DAYS_BACK = 7;

/** A morning time is about the day before: that early there is nothing to sum up yet. */
export function isAboutPreviousDay(time: string): boolean {
  return Number(time.slice(0, 2)) < 12;
}

export function dueAt(date: string, time: string): Date {
  const due = parseDateKey(isAboutPreviousDay(time) ? nextDateKey(date) : date);
  due.setHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)), 0, 0);
  return due;
}

/** Days whose time has come, latest first. */
export function dueDates({ time, since }: AutoSummarySettings, now: Date): string[] {
  if (!since) return [];
  return Array.from({ length: DAYS_BACK }, (_, back) => toDateKey(addDays(now, -back))).filter(
    (date) => date >= since && dueAt(date, time) <= now,
  );
}

export function nextDueAt(time: string, now: Date): Date {
  const candidates = [-1, 0, 1].map((days) => dueAt(toDateKey(addDays(now, days)), time));
  return candidates.find((due) => due > now) ?? candidates[2];
}
