/** Catches up on summaries and arranges for the next one. */

import { aiProvider } from '@/features/ai/provider';
import { allowReadingWhileLocked } from '@/features/notion/token-store';
import { loadJournalHome } from '@/features/storage/home';
import { cancelBackgroundRun, scheduleBackgroundRun } from '@/lib/background-run';
import { toDateKey } from '@/lib/date';

import { nextDueAt } from './due-days';
import { loadSummaryLog } from './log';
import { summaryProblem } from './problem';
import { pendingDates, runAutoSummary } from './run-auto-summary';
import {
  loadAutoSummarySettings,
  saveAutoSummarySettings,
  type AutoSummarySettings,
} from './settings';

const RETRY_MS = 15 * 60_000;

/** For when the time comes while the app is open. */
let timer: ReturnType<typeof setTimeout> | undefined;

/** Resolves to whether iOS will run the app for it in the background. */
async function arrangeNext(settings: AutoSummarySettings, caughtUp: boolean): Promise<boolean> {
  clearTimeout(timer);
  if (!settings.enabled) {
    await cancelBackgroundRun();
    return false;
  }
  const now = new Date();
  const next = caughtUp ? nextDueAt(settings.time, now) : new Date(now.getTime() + RETRY_MS);
  timer = setTimeout(() => void syncAutoSummary(), next.getTime() - now.getTime());
  const [home, provider] = await Promise.all([loadJournalHome(), aiProvider.load()]);
  return scheduleBackgroundRun(next, {
    needsNetwork: home === 'notion' || provider === 'claude',
  });
}

/** Safe to call at any time; days that are done are not touched again. */
export async function syncAutoSummary(): Promise<void> {
  // In case iOS stops the app before this is through.
  await arrangeNext(await loadAutoSummarySettings(), false);
  const caughtUp = await runAutoSummary();
  // Read again: it may have been turned off meanwhile.
  await arrangeNext(await loadAutoSummarySettings(), caughtUp);
}

/** After the user chose another AI or key, which may be what a run was waiting for. */
export async function retryWithNewAi(): Promise<void> {
  await summaryProblem.save(null);
  await syncAutoSummary();
}

/** Resolves to whether it will also run while the app isn't open. */
export async function changeAutoSummary(
  change: Partial<Pick<AutoSummarySettings, 'enabled' | 'time'>>,
): Promise<boolean> {
  const previous = await loadAutoSummarySettings();
  const next = { ...previous, ...change };
  if (next.enabled && !previous.enabled) {
    next.since = toDateKey(new Date());
    // The phone is usually locked when iOS finds the time.
    await allowReadingWhileLocked();
  }
  await saveAutoSummarySettings(next);
  // Not right away when the new time is already past: it may still be on the
  // way to another one.
  return arrangeNext(next, pendingDates(next, await loadSummaryLog()).length === 0);
}
