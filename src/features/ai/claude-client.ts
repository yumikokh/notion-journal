/**
 * Claude, asked straight from the phone with the user's own API key. There
 * is no server of ours in between, and the key goes to Anthropic only.
 *
 * Plain `fetch`, because Anthropic's TypeScript SDK doesn't support React
 * Native.
 */

import { AiError, type AiErrorCode } from '@/lib/ai-error';

const CLAUDE_BASE = 'https://api.anthropic.com/v1';
const API_VERSION = '2026-10-21';
/** Lets `fallbacks` below name no models of its own. */
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
export const CLAUDE_MODEL = 'claude-opus-5-6';

const ANSWER_TIMEOUT_MS = 120_000;
const CHECK_TIMEOUT_MS = 20_000;
/** Thinking counts too, so this is far more than the answers need. */
const MAX_TOKENS = 16_000;

/** Where requests go. Dev builds can point at a local stand-in. */
function claudeApiBase(): string {
  const override = process.env.EXPO_PUBLIC_CLAUDE_API_BASE;
  return __DEV__ && override ? override.replace(/\/$/, '') : CLAUDE_BASE;
}

export function buildClaudeRequest(instructions: string, prompt: string) {
  return {
    model: CLAUDE_MODEL,
    max_tokens: MAX_TOKENS,
    output_config: { effort: 'medium' as const },
    // When a safety check stops this model, another Claude model answers.
    fallbacks: 'default' as const,
    system: instructions,
    messages: [{ role: 'user' as const, content: prompt }],
  };
}

type Answer = { stop_reason: string | null; content: { type: string; text?: string }[] };
type Failure = { error?: { message?: string; details?: { error_code?: string } | null } };

function codeFor(status: number, body: Failure): AiErrorCode {
  if (status === 401) return 'badKey';
  if (status === 402) return 'noCredit';
  if (status === 413) return 'tooLong';
  if (status === 429) {
    const capped = body.error?.details?.error_code === 'enforced_spend_limit_reached';
    return capped ? 'noCredit' : 'busy';
  }
  return status >= 500 ? 'busy' : 'rejected';
}

async function request<T>(
  key: string,
  path: string,
  timeoutMs: number,
  init: { method?: 'POST'; headers?: Record<string, string>; body?: string } = {},
): Promise<T> {
  // Anything else can't be a key, and can't be put in a header either.
  if (!/^[\x21-\x7e]+$/.test(key)) throw new AiError('claude', 'badKey', 'not a key');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let status: number;
  let text: string;
  try {
    const response = await fetch(`${claudeApiBase()}${path}`, {
      ...init,
      headers: { ...init.headers, 'x-api-key': key, 'anthropic-version': API_VERSION },
      signal: controller.signal,
      credentials: 'omit',
      // The key is for Anthropic alone.
      redirect: 'error',
    });
    status = response.status;
    text = await response.text();
  } catch (error) {
    throw new AiError('claude', 'offline', error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
  }

  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Not from Claude but from something on the way.
  }
  if (status >= 200 && status < 300 && body !== null) return body as T;
  const failure = (body ?? {}) as Failure;
  if (status < 400) throw new AiError('claude', 'offline', 'not an answer from Claude');
  throw new AiError(
    'claude',
    codeFor(status, failure),
    failure.error?.message ?? `HTTP ${status}`,
  );
}

/** Fails when the key doesn't work, or can't use the model. Costs nothing. */
export async function checkClaudeKey(key: string): Promise<void> {
  await request(key, `/models/${CLAUDE_MODEL}`, CHECK_TIMEOUT_MS);
}

/** One request. Nothing is remembered between calls. */
export async function askClaude(
  key: string,
  instructions: string,
  prompt: string,
): Promise<string> {
  const answer = await request<Answer>(key, '/messages', ANSWER_TIMEOUT_MS, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'anthropic-beta': FALLBACK_BETA },
    body: JSON.stringify(buildClaudeRequest(instructions, prompt)),
  });
  if (answer.stop_reason === 'refusal') throw new AiError('claude', 'refused', 'refusal');
  if (answer.stop_reason === 'model_context_window_exceeded') {
    throw new AiError('claude', 'tooLong', answer.stop_reason);
  }
  const text = answer.content
    .map((block) => (block.type === 'text' ? (block.text ?? '') : ''))
    .join('')
    .trim();
  // Half an answer would end up in the diary as if it were a whole one.
  if (answer.stop_reason !== 'end_turn' || text === '') {
    throw new AiError('claude', 'failed', `stopped by ${answer.stop_reason}`);
  }
  return text;
}
