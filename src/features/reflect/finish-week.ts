/**
 * Keeps what a week amounted to in the journal, once, after it is over. A
 * page that has words of its own is left alone: the user's, or an assistant's
 * that writes straight to Notion.
 */

import { aiProvider } from '@/features/ai/provider';
import { loadWritingStyle } from '@/features/ai/writing-style';
import { habitsOf, loadNotionMapping } from '@/features/notion/mapping-config';
import { outbox } from '@/features/outbox/instance';
import type { Operation } from '@/features/outbox/outbox';
import { currentStore } from '@/features/storage/current-store';
import { openDeviceStore } from '@/features/storage/device-db';
import { loadJournalHome } from '@/features/storage/home';
import { featuresOf, namedHabits } from '@/features/storage/journal-features';
import { toDateKey } from '@/lib/date';
import { StoredValue } from '@/lib/stored-value';

import { loadDigest, updateDigest } from './digest-store';
import { digestPage, plainLead, withHardDays } from './digest-text';
import { makeDigest } from './make-digest';
import { canDigest, isWorthDigesting } from './week-digest';
import { buildWeekFacts } from './week-facts';
import { weekItems } from './week-items';
import { getWeekRange, shiftWeek, type WeekRange } from './week-range';

const isAbout = (operation: Operation, { start, end }: WeekRange) =>
  operation.kind === 'reflection'
    ? operation.weekStart === start
    : operation.date >= start && operation.date <= end;

const underWay = new Map<string, Promise<void>>();

/** Safe to repeat. Fails when it has to wait for a connection or for the AI. */
export function finishWeek(range: WeekRange): Promise<void> {
  const running =
    underWay.get(range.start) ??
    finish(range).finally(() => {
      underWay.delete(range.start);
    });
  underWay.set(range.start, running);
  return running;
}

async function finish(range: WeekRange): Promise<void> {
  const today = toDateKey(new Date());
  if (range.end >= today || (await loadDigest(range.start)).page !== null) return;

  const [home, mapping] = await Promise.all([loadJournalHome(), loadNotionMapping()]);
  if (featuresOf(home, mapping).reflectionFields === null) return; // nowhere to keep it

  // What hasn't arrived is missing from what is read below.
  await outbox.flush();
  if (outbox.getState().operations.some((operation) => isAbout(operation, range))) return;

  const store = await currentStore();
  const reflection = await store.readReflection(range);
  if (reflection && reflection.bodyMarkdown.trim() !== '') {
    return updateDigest(range.start, { page: '' });
  }

  const found = await store.readEntries(shiftWeek(range, -1).start, range.end);
  const entries = found
    .filter(({ date }) => date >= range.start)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (entries.length === 0) return;
  const bodies = await store.readBodies(entries);
  const items = weekItems(entries, bodies);
  const habits =
    home === 'device'
      ? namedHabits(await (await openDeviceStore()).readHabits())
      : habitsOf(mapping.daily);
  const previous = found.filter(({ date }) => date < range.start);
  const facts = buildWeekFacts(range, { entries, bodies, items, habits, previous }, today);

  const digest =
    canDigest(await aiProvider.load()) && isWorthDigesting(items)
      ? await makeDigest(range.start, items)
      : null;
  const lead = digest
    ? withHardDays(digest.lead, items, (await loadWritingStyle()).tone)
    : plainLead(facts);
  const page = digestPage(lead, digest, items, facts);
  // First, so that the screen knows the page for its own as soon as it is there.
  await updateDigest(range.start, { page });
  await outbox.saveReflection({
    weekStart: range.start,
    weekEnd: range.end,
    fields: {},
    summary: page,
  });
}

/** The day this began, as nobody expects pages for the time before it. */
const since = new StoredValue<string | null>('nikki.week_digest_since', (raw) => raw);

/** What the last week amounted to, unless it was over before this was there. */
export async function finishLastWeek(): Promise<void> {
  const now = new Date();
  const began = await since.load();
  if (began === null) return since.save(toDateKey(now));
  const lastWeek = shiftWeek(getWeekRange(now), -1);
  if (lastWeek.end >= began) await finishWeek(lastWeek);
}

/** Test helper — forget the in-memory copy between cases. */
export const resetWeekDigestSince = since.reset;
