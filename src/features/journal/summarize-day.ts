/** The day in two or three sentences, written by the AI the user chose. */

import { summarizeText } from '@/features/ai/generate';

/** Used unless the user wrote their own in Settings, which then replaces it. */
export const DAY_SUMMARY_INSTRUCTIONS = `あなたは日記の編集者です。提供される本文から、その日のハイライトを日本語の短い日記としてまとめます。

## 文構造・分量の絶対ルール

- 本文の長さや話題数に関わらず、出力は必ず2〜3文・最大3文に収める。長い日でも文を増やさない
- 本文に話題が複数あっても全部を網羅しない。その日で最も印象的な1〜2件だけを選んで書く
- 異なる出来事は必ず別の文に分ける。1文に複数の出来事を詰め込まない
- 読点（、）で異なる出来事をつなげない。出来事が変わるなら句点（。）で区切る
- 各文は短く（目安40字以内）

## 内容のルール

- 選んだ出来事のきっかけと、本文に書いてある気持ちを一緒に書く。気持ちが書いてなければ、足さない
- 時刻や「夕方」などの時間帯は書かない
- 本文の行をそのまま写さず、ふつうの文にする
- 本文の具体的な出来事や感情を拾い、抽象的・汎用的な表現は避ける
- 本文に明示されていない主語・人物・関係・因果を推測で補わない。書かれていないことは書かない（例:「車買ってくれたらいいよと言われた」→誰が言ったか・誰が買うかは不明なので「親が」等と決めつけず、曖昧なまま書く）
- 出力はハイライト本文のみ。前置き・引用符・絵文字は不要`;

/**
 * Only sent along with events. The model on the phone repeats what its
 * instructions mention: told about events on a day without any, it makes
 * up a line of them.
 */
const CALENDAR_INSTRUCTIONS = `

## カレンダー

- 本文に書かれていない予定も、その日にあった出来事の候補として扱ってよい（上の分量ルールの範囲で、印象的なら織り込む）
- 時刻の羅列や予定の丸写しはしない。本文の流れに自然に溶け込ませ、地の文にする
- 予定のタイトル以上の詳細や感情を捏造しない（例:「草取り」→「草取りをした」は可、「草取りで汗だくになった」は不可）
- 本文と予定が矛盾するときは本文を優先する`;

/** Post times ("09:00 …"). Left in, the model copies them line by line. */
const POST_TIME = /^(?:\*\*)?\d{1,2}:\d{2}(?:\*\*)?[ \t]+/gm;

/** The day's own text, with its calendar events marked as a separate source. */
export function buildDayPrompt(text: string, calendarContext = ''): string {
  const calendar = calendarContext.trim();
  return calendar ? `# 本文\n\n${text}\n\n# その日の予定\n\n${calendar}` : text;
}

export async function summarizeDay(
  text: string,
  options: { calendarContext?: string; instructions?: string | null } = {},
): Promise<string> {
  const { calendarContext = '', instructions } = options;
  // The user's own instructions may well want the times, so those get the text as it is.
  if (instructions != null) return summarizeText(instructions, buildDayPrompt(text, calendarContext));
  const hasEvents = calendarContext.trim() !== '';
  const answer = await summarizeText(
    DAY_SUMMARY_INSTRUCTIONS + (hasEvents ? CALENDAR_INSTRUCTIONS : ''),
    buildDayPrompt(text.replace(POST_TIME, ''), calendarContext),
  );
  // Sometimes every sentence comes as its own paragraph; a short diary is one.
  return answer.replace(/\s*\n\s*/g, '');
}
