/** The sentences about a week that need no AI, and the page that is kept of it. */

import type { Tone } from '@/features/ai/writing-style';
import { FEELINGS, FEELING_LABELS } from '@/features/journal/feelings';
import { weekdayOf } from '@/lib/date';

import type { WeekDigest } from './week-digest';
import type { WeekFacts } from './week-facts';
import { isHard, type WeekItem } from './week-items';

type Counted = { name: string; count: number };

/** The names with the highest count; none when nothing was counted. */
function mostCounted(counted: Counted[]): { names: string[]; count: number } {
  const count = Math.max(0, ...counted.map((one) => one.count));
  return { count, names: counted.filter((one) => count > 0 && one.count === count).map((one) => one.name) };
}

const list = (names: string[]) => names.join(names.length > 2 ? '、' : 'と');

function moodSentence({ days }: WeekFacts): string {
  const counted = FEELINGS.map((feeling) => ({
    name: `「${FEELING_LABELS[feeling]}」`,
    count: days.filter((day) => day.feeling === feeling).length,
  })).filter(({ count }) => count > 0);
  const { names, count } = mostCounted(counted);
  if (names.length === 0) return '';
  if (names.length > 1) return `気分は${list(names)}が${count}日ずつ。`;
  return `気分は${names[0]}が${count}日${counted.length > 1 ? 'でいちばん多い' : ''}。`;
}

/** Only what was done; what wasn't is for the table, without a word on it. */
function habitSentence({ habits }: WeekFacts): string {
  const { names, count } = mostCounted(habits);
  if (names.length === 0) return '';
  return `${list(names)}は${count}日${names.length > 1 ? 'ずつ' : ''}できた。`;
}

/** The week in numbers, for when there is no AI to read it. */
export function plainLead(facts: WeekFacts): string {
  const sentences = moodSentence(facts) + habitSentence(facts);
  if (sentences !== '') return sentences;
  const { recordedDays, posts, photos } = facts;
  const wrote =
    posts > recordedDays ? `${recordedDays}日で${posts}回書いた` : `書いたのは${recordedDays}日`;
  return photos.length > 0 ? `${wrote}。写真は${photos.length}枚。` : `${wrote}。`;
}

const HARD_SENTENCES: Record<Tone, { some: string; many: string }> = {
  plain: { some: 'しんどいことがあった。', many: 'しんどい日が多かった。' },
  polite: { some: 'しんどいことがありました。', many: 'しんどい日が多い週でした。' },
  casual: { some: 'しんどいことがあったね。', many: 'しんどい日が多かったね。' },
};
const MANY_HARD_DAYS = 3;

/**
 * The AI isn't told about hard days, so that it can't reword them, and its
 * summary would read as if there had been none.
 */
export function withHardDays(lead: string, items: WeekItem[], tone: Tone | null): string {
  const dates = [...new Set(items.filter(isHard).map((item) => item.date))];
  if (dates.length === 0) return lead;
  const { some, many } = HARD_SENTENCES[tone ?? 'plain'];
  if (dates.length >= MANY_HARD_DAYS) return many + lead;
  return `${lead}${list(dates.map((date) => `${weekdayOf(date)}曜`))}に、${some}`;
}

const MAX_LINE = 200;
const line = ({ date, text }: Pick<WeekItem, 'date' | 'text'>) => {
  const words = text.replace(/\s*\n\s*/g, ' ');
  return `${weekdayOf(date)}　${words.length > MAX_LINE ? `${words.slice(0, MAX_LINE)}…` : words}`;
};

/**
 * What is kept of a week, one paragraph to a line. A day's own page still
 * has everything, so this doesn't repeat what no topic is about.
 */
export function digestPage(
  lead: string,
  digest: WeekDigest | null,
  items: WeekItem[],
  { habits }: WeekFacts,
): string {
  const events = digest
    ? [...digest.topics.map(({ title, text }) => `**${title}**　${text}`), ...items.filter(isHard).map(line)]
    : items.map(line);
  const done = habits.filter(({ count }) => count > 0).map(({ name, count }) => `${name}${count}日`);
  return [lead, ...events, ...(done.length > 0 ? [`**習慣**　${done.join('、')}`] : [])].join('\n');
}

/** Notion gives text back with marks and spaces of its own. */
export function isSamePage(a: string, b: string): boolean {
  const bare = (text: string) => text.replace(/<br\s*\/?>|[\s\\*]/g, '');
  return bare(a) === bare(b);
}
