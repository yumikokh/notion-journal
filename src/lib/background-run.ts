/**
 * Work while the app isn't open (modules/background-run). iOS decides when:
 * not before the asked time, and possibly hours after it. Anything scheduled
 * here must also be caught up on when the app is opened.
 */

import { requireOptionalNativeModule } from 'expo';

type BackgroundRunModule = {
  schedule(at: number, needsNetwork: boolean): Promise<boolean>;
  cancel(): Promise<void>;
  finish(): Promise<void>;
  addListener(event: 'onRun', listener: () => void): { remove(): void };
};

const native = requireOptionalNativeModule<BackgroundRunModule>('BackgroundRun');

/** Replaces an earlier request. False when iOS won't run this app in the background. */
export async function scheduleBackgroundRun(
  at: Date,
  options: { needsNetwork: boolean },
): Promise<boolean> {
  return (await native?.schedule(at.getTime(), options.needsNetwork)) ?? false;
}

export async function cancelBackgroundRun(): Promise<void> {
  await native?.cancel();
}

/** Register the one thing to do when iOS gives the app time. */
export function onBackgroundRun(work: () => Promise<unknown>): void {
  native?.addListener('onRun', () => {
    // iOS counts unreported time against the app, so always say it is over.
    void work()
      .catch(() => {})
      .finally(() => native.finish());
  });
}
