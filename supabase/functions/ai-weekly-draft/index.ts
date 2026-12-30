// Draft a weekly reflection: a short summary plus the four fields the user
// would otherwise write by hand. The app puts the result in its editor as a
// starting point; nothing here is saved.
//
// Input:  { weekStart, weekEnd (inclusive, YYYY-MM-DD), entries: Entry[],
//           calendarContext?: string }
// Output: { summary, good: string[], problem: string[], tryNext: string[],
//           nextGoal: string[] }
//
// The app sends the week's entries itself. This function has no access to
// anyone's Notion and stores nothing.

import { handleOptions, json } from '../_shared/cors.ts';
import { buildPromptBody, parseDraft, readRequest } from './draft.ts';

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY');
const MODEL = 'claude-sonnet-4-6';

const SYSTEM_PROMPT = `あなたは内省支援のコーチです。ユーザーの1週間分のジャーナルを読み、週次ふりかえりの下書きを返します。下書きは本人が読み返して書き直すためのものです。

## トーン

- まず、ねぎらいと共感を先に。がんばったこと・続けられたことを見つけて言葉にしてください
- できなかったことへのダメ出しはせず、「こうしてみるのはどう?」という提案の形で伝えてください
- やわらかい日本語（です・ます調）で、コーチが隣で話しかけているような温度感にしてください

## 入力

- デイリージャーナル
- カレンダーの予定（連携している人だけ）

予定が付く週では、ジャーナルと予定を突き合わせて「計画と実態のギャップ」
「時間の使い方のパターン」「予定が並んだ日と感情の関係」など、両方を
見ないと気付けない観察を優先してください。

## 出力フォーマット (厳守)

必ず以下の JSON のみを返してください。前置き・コードフェンス・説明文を一切含めないこと。

{
  "summary": "string (3〜4文。具体的な出来事と感情の流れを、ねぎらいを添えて手短に)",
  "good":     ["string", ...],   // よかったこと。1〜3項目
  "problem":  ["string", ...],   // よくなかったこと。1〜3項目
  "tryNext":  ["string", ...],   // トライできること。1〜3項目
  "nextGoal": ["string", ...]    // 次の具体目標。1〜2項目。来週できたかどうかを判断できる形で
}

## 内容のルール

- 抽象的・汎用的なアドバイスではなく、ユーザーが書いた具体的な出来事・感情を引用すること
- 分量は絞って濃く。項目を水増しせず、本当に伝えたいことだけに厳選する
- problem は責める言い方にせず、事実と気持ちをそのまま書く。tryNext は「〜してみる」の形で前向きに
- 出力は日本語。1項目あたり40〜80字を目安に簡潔に
- 記録が薄い週は無理に埋めず、書けている範囲を丁寧に扱う。観察できなかったことは正直にそう書く`;

type AnthropicResponse = {
  content?: { type: string; text?: string }[];
};

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!ANTHROPIC_API_KEY) return json({ error: 'ANTHROPIC_API_KEY env not set' }, 500);

  const input = readRequest(await req.json().catch(() => null));
  if ('error' in input) return json({ error: input.error }, 400);

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildPromptBody(input) }],
      }),
    });
    if (!res.ok) {
      return json({ error: `Claude API failed (${res.status})`, detail: await res.text() }, 502);
    }

    const data = (await res.json()) as AnthropicResponse;
    const text = data.content?.find((c) => c.type === 'text')?.text ?? '';
    const draft = parseDraft(text);
    if (!draft) {
      return json({ error: 'AI returned malformed JSON', detail: text.slice(0, 500) }, 502);
    }
    return json(draft);
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
