/**
 * A week put together by Claude: a few sentences on all of it, and what
 * happened by topic. Every topic says which entries it is about, so the
 * user's own words are never more than a tap away, and a topic about
 * nothing that was written is thrown out.
 *
 * Not by the phone's own model. Measured on a phone with made-up weeks, it
 * copied the entries one by one instead of putting them together, and made
 * up connections between them when pushed.
 */

import { generate } from '@/features/ai/generate';
import {
  DEFAULT_STYLE,
  ruleInstructions,
  type Length,
  type Tone,
  type WritingStyle,
} from '@/features/ai/writing-style';
import { FEELING_LABELS } from '@/features/journal/feelings';
import { AiError, type AiProvider } from '@/lib/ai-error';
import { weekdayOf } from '@/lib/date';

import { isHard, type WeekItem } from './week-items';

export type DigestTopic = {
  title: string;
  text: string;
  /** What it was written from. */
  items: Pick<WeekItem, 'date' | 'text'>[];
};
export type WeekDigest = { lead: string; topics: DigestTopic[] };

export function canDigest(provider: AiProvider): boolean {
  return provider === 'claude';
}

/** With fewer, the words themselves are quicker to read than a summary. */
const MIN_ITEMS = 3;

/** What an AI may see. */
export function digestItems(items: WeekItem[]): WeekItem[] {
  return items.filter((item) => !isHard(item));
}

export function isWorthDigesting(items: WeekItem[]): boolean {
  return digestItems(items).length >= MIN_ITEMS;
}

const TONES: Record<Tone, string> = {
  polite: '「〜しました」「〜でした」のような「です・ます」で書く',
  plain: '「〜した」「〜だった」のような「だ・である」で書く。「です・ます」は使わない',
  casual: '友だちに話すような、くだけた話しことばで書く',
};

const LENGTHS: Record<Length | 'usual', { lead: string; topic: string }> = {
  short: { lead: '1文', topic: '1文' },
  usual: { lead: '2文', topic: '1〜2文' },
  long: { lead: '3〜4文', topic: '2〜3文' },
};

export function digestInstructions(style: WritingStyle): string {
  const length = LENGTHS[style.length ?? 'usual'];
  return `あなたは、本人の1週間の日記を、1ページのまとめにする人です。本人が読み返して、どんな週だったかをすぐ思い出せるように書きます。

## 日記の形

1行に1件、月曜から日曜の順に並んでいる。
[番号] 曜日 本文（そのときの気分）
気分は、読み取るための手がかり。文には書かない。

## 書き方

- 日記にある出来事と言葉だけを使う。理由、気持ち、人の関係を推測して足さない
- だれがしたか、だれが言ったかが書いてなければ、書かないままにする
- 数や名前は、日記のとおりに写す
- あとの日に片づいたことは、片づいたと書く
- よい週・悪い週といった評価、ほめことば、助言は書かない
- ${TONES[style.tone ?? 'plain']}

## 返す形

【まとめ】
この1週間で印象に残ることを${length.lead}で。全部は書かない
【話題の名前】[もとにした番号]
その話題のことを${length.topic}で。いつのことかわかるように、曜日を入れる

- 話題は2〜5個。同じ話題なら、曜日が離れていても1つにまとめる
- 話題の名前は、「仕事」「食べたもの」「人」「くらし」のような短い言葉にする
- 番号は [2][5] のように、もとにした全部を書く。本文の中には書かない
- どの番号も、いちばん合う話題に入れる
- 前置きや、ほかの見出しは書かない${ruleInstructions(style)}`;
}

export function buildDigestPrompt(items: WeekItem[]): string {
  return items
    .map(({ date, feeling, text }, index) => {
      const mood = feeling ? `（${FEELING_LABELS[feeling]}）` : '';
      return `[${index + 1}] ${weekdayOf(date)} ${text.replace(/\s*\n\s*/g, ' ')}${mood}`;
    })
    .join('\n');
}

const HEADING = /^[#*\s]*【(.+?)】(.*)$/;
const CITATION = /\[\s*\d+(?:\s*[,、]\s*\d+)*\s*\]/g;

/** Null when it isn't what was asked for. */
export function parseDigest(answer: string, items: WeekItem[]): WeekDigest | null {
  const sections: { title: string; cited: string; lines: string[] }[] = [];
  for (const line of answer.split('\n')) {
    const heading = line.match(HEADING);
    if (heading) {
      sections.push({ title: heading[1].trim(), cited: heading[2], lines: [] });
    } else {
      sections.at(-1)?.lines.push(line.replace(/^\s*[-・•*]\s+/, '').trim());
    }
  }
  const topics: DigestTopic[] = [];
  let lead = '';
  for (const { title, cited, lines } of sections) {
    const text = lines.join('').replace(CITATION, '').trim();
    if (title === 'まとめ') {
      lead ||= text;
      continue;
    }
    const numbers = [...new Set((cited.match(/\d+/g) ?? []).map(Number))].sort((a, b) => a - b);
    const sources = numbers.flatMap((number) => items[number - 1] ?? []);
    if (text === '' || sources.length === 0) continue;
    topics.push({ title, text, items: sources.map(({ date, text: words }) => ({ date, text: words })) });
  }
  return lead !== '' && topics.length > 0 ? { lead, topics } : null;
}

export async function digestWeek(
  items: WeekItem[],
  style: WritingStyle = DEFAULT_STYLE,
): Promise<WeekDigest> {
  const readable = digestItems(items);
  const answer = await generate(digestInstructions(style), buildDigestPrompt(readable));
  const digest = parseDigest(answer, readable);
  if (!digest) throw new AiError('claude', 'failed', 'no known headings in the answer');
  return digest;
}
