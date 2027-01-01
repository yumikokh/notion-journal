/**
 * AI draft of a weekly reflection. The answer becomes plain text in the same
 * four fields the user writes by hand, so a draft is edited and saved exactly
 * like anything else.
 */

import { generate } from '@/features/ai/generate';
import { aiProvider } from '@/features/ai/provider';
import { buildWeekCalendarContext } from '@/features/calendar/calendar-context';
import { summarizeDay } from '@/features/journal/summarize-day';
import type { HabitDef } from '@/features/notion/mapping-config';
import type { MonthEntry } from '@/features/notion/types';
import { AiError, isTooLong } from '@/lib/ai-error';
import type { CalendarEvent } from '@/lib/supabase';

import type { ReflectionDraft } from './use-reflection-draft';
import {
  EMPTY_FIELDS,
  type ReflectionFieldKey,
  type ReflectionFields,
  type WeeklyReflection,
} from './weekly-reflection';

export type WeeklyDraft = { fields: ReflectionFields; summary: string };

export type WeekMaterial = {
  entries: MonthEntry[];
  /** Page body (Notion markdown) by date. */
  bodies: Record<string, string>;
  events: CalendarEvent[];
};

/** The headings below come back in the answer; `HEADINGS` reads them. */
const WEEK_INSTRUCTIONS = `あなたは、本人の1週間の日記を読んで、週のふりかえりの下書きを書く人です。下書きは本人が読み返して直します。

## 書き方

- 日記にある出来事と気持ちだけを使う。書かれていないことは足さない
- 日記は古い日から順に並んでいる。あとの日に片づいたことを、終わっていないとは書かない
- 1行に1つ、20〜50字の短い文。やわらかい「です・ます」で書く
- できなかったことを責めない

## 返す形（この見出しをそのまま使う）

【まとめ】
この1週間の流れを2〜3文で
【よかったこと】
- 1〜3行
【よくなかったこと】
- 1〜3行
【トライできること】
- 1〜2行。「〜してみる」で終える
【次の目標】
- 1行。日曜の時点でまだ残っていることから1つ選び、来週できたかどうかがわかる形にする

## 例

【まとめ】
引っ越しの準備で慌ただしい週でした。水曜に疲れが出ましたが、友だちの手伝いで日曜に終えられました。
【よかったこと】
- 友だちが手伝ってくれて、荷造りが日曜に終わった
【よくなかったこと】
- 水曜に疲れて、夕飯を食べずに寝てしまった
【トライできること】
- 荷造りの日は、先に夕飯の時間を決めてみる
【次の目標】
- 平日に3回、23時までにふとんに入る`;

const HEADINGS: Record<string, ReflectionFieldKey | 'summary'> = {
  まとめ: 'summary',
  よかったこと: 'good',
  よくなかったこと: 'problem',
  トライできること: 'tryNext',
  次の目標: 'nextGoal',
};

export function buildWeekPrompt(
  { entries, bodies, events }: WeekMaterial,
  habits: HabitDef[],
): string {
  const days = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => {
      const done = habits.filter((habit) => entry.habits[habit.key]).map((habit) => habit.name);
      const lines = [`## ${entry.date}`];
      if (entry.feeling) lines.push(`- 気分: ${entry.feeling}`);
      if (done.length > 0) lines.push(`- 習慣: ${done.join('、')}`);
      if (entry.diary.trim()) lines.push(`- 日記: ${entry.diary.trim()}`);
      const body = bodies[entry.date]?.trim();
      if (body) lines.push(`\n${body}`);
      return lines.join('\n');
    });
  const calendar = buildWeekCalendarContext(events);
  if (calendar) days.push(`# カレンダーの予定\n\n${calendar}`);
  return days.join('\n\n');
}

/** Read the answer by its headings; null when it isn't what we asked for. */
export function parseWeeklyDraft(answer: string): WeeklyDraft | null {
  const sections: Record<ReflectionFieldKey | 'summary', string[]> = {
    summary: [],
    good: [],
    problem: [],
    tryNext: [],
    nextGoal: [],
  };
  let current: string[] | null = null;
  for (const line of answer.split('\n')) {
    const heading = line.match(/^[#\s]*【(.+?)】(.*)$/);
    if (heading) {
      const key = HEADINGS[heading[1].trim()];
      current = key ? sections[key] : null;
    }
    const text = (heading ? heading[2] : line).replace(/^\s*[-・•*]\s*/, '').trim();
    if (text) current?.push(text);
  }
  const fields: ReflectionFields = {
    good: sections.good.join('\n'),
    problem: sections.problem.join('\n'),
    tryNext: sections.tryNext.join('\n'),
    nextGoal: sections.nextGoal.join('\n'),
  };
  if (Object.keys(EMPTY_FIELDS).every((key) => fields[key as ReflectionFieldKey] === '')) return null;
  return { fields, summary: sections.summary.join('\n') };
}

/**
 * The same week in fewer words: a day's own diary stands in for its posts,
 * days without one are summarized first, and events keep only their titles.
 */
async function condense({ entries, bodies, events }: WeekMaterial): Promise<WeekMaterial> {
  const shorter: Record<string, string> = {};
  for (const { date, diary } of entries) {
    const body = bodies[date]?.trim();
    if (body && !diary.trim()) shorter[date] = await summarizeDay(body);
  }
  return {
    entries,
    bodies: shorter,
    events: events.map((event) => ({ ...event, description: undefined })),
  };
}

export async function draftWeek(
  material: WeekMaterial,
  habits: HabitDef[],
): Promise<WeeklyDraft> {
  let answer: string;
  try {
    answer = await generate(WEEK_INSTRUCTIONS, buildWeekPrompt(material, habits));
  } catch (error) {
    if (!isTooLong(error)) throw error;
    answer = await generate(WEEK_INSTRUCTIONS, buildWeekPrompt(await condense(material), habits));
  }
  const draft = parseWeeklyDraft(answer);
  if (!draft) {
    throw new AiError(await aiProvider.load(), 'failed', 'no known headings in the answer');
  }
  return draft;
}

/**
 * Put an AI draft into the editor. With `keepWritten`, fields that already
 * hold text stay as they are. The summary goes to the page body, so it is
 * only offered while that is still empty.
 */
export function applyAiDraft(
  ai: WeeklyDraft,
  current: WeeklyReflection,
  fields: ReflectionFieldKey[],
  keepWritten: boolean,
): ReflectionDraft {
  const next: Partial<ReflectionFields> = {};
  for (const key of fields) {
    next[key] = keepWritten && current[key].trim() !== '' ? current[key] : ai.fields[key];
  }
  return { fields: next, summary: current.bodyMarkdown.trim() === '' ? ai.summary : '' };
}
