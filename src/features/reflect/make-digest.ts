import { loadStyleForAi } from '@/features/ai/generate';
import { isHopeless } from '@/lib/ai-error';

import { loadDigest, updateDigest } from './digest-store';
import { buildDigestPrompt, digestItems, digestWeek, type WeekDigest } from './week-digest';
import type { WeekItem } from './week-items';

/** Tells whether there is anything new since a digest was made. */
export function digestSource(items: WeekItem[]): string {
  return buildDigestPrompt(digestItems(items));
}

const underWay = new Map<string, Promise<WeekDigest | null>>();

/**
 * The digest of a week, asked for only when there is something new to read.
 * The screen and the run that finishes a week may both want it at once, and
 * it is to be paid for once. Null when the AI can't do anything with it.
 */
export function makeDigest(weekStart: string, items: WeekItem[]): Promise<WeekDigest | null> {
  const running =
    underWay.get(weekStart) ??
    make(weekStart, items).finally(() => {
      underWay.delete(weekStart);
    });
  underWay.set(weekStart, running);
  return running;
}

async function make(weekStart: string, items: WeekItem[]): Promise<WeekDigest | null> {
  const source = digestSource(items);
  const stored = await loadDigest(weekStart);
  if (stored.source === source) return stored.digest;
  let digest: WeekDigest | null = null;
  try {
    digest = await digestWeek(items, await loadStyleForAi());
  } catch (error) {
    if (!isHopeless(error)) throw error;
  }
  await updateDigest(weekStart, { source, digest });
  return digest;
}
