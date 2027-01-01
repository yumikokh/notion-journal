import { AiError, type AiErrorCode } from '@/lib/ai-error';

import { NotionApiError, NotionNetworkError } from './client';
import { NotionNotReadyError } from './session';

function describeAiError({ provider, code, detail }: AiError): string {
  const name = provider === 'claude' ? 'Claude' : 'iPhoneのAI';
  const messages: Record<AiErrorCode, string> = {
    tooLong: `文章が長すぎて、${name}では扱えませんでした。`,
    refused: `この内容は、${name}では扱えませんでした。`,
    busy: `${name}が混み合っています。少し待ってから、もう一度お試しください。`,
    unavailable: `${name}の準備ができていません。少し待ってから、もう一度お試しください。`,
    failed: 'うまく書けませんでした。もう一度お試しください。',
    offline: `${name}に届きませんでした。電波を確かめて、もう一度お試しください。`,
    badKey: 'ClaudeのAPIキーが見つからないか、使えなくなっています。設定の「AI」を確かめてください。',
    noCredit: 'Claudeの残高か利用枠が足りません。Claude Consoleの請求の画面を確かめてください。',
    // About this particular account or request, so Claude's words help most.
    rejected: `${name}に断られました（${detail}）`,
  };
  return messages[code];
}

/** What went wrong and what to do about it, in words for the screen. */
export function describeError(error: unknown): string {
  if (error instanceof NotionNetworkError) {
    return 'Notionに届きませんでした。電波を確かめて、もう一度お試しください。';
  }
  if (error instanceof NotionNotReadyError) {
    return error.missing === 'connection'
      ? 'Notionにつながっていません。'
      : 'データベースが選ばれていません。';
  }
  if (error instanceof NotionApiError) {
    if (error.status === 401) return 'トークンが正しくないか、使えなくなっています。';
    if (error.status === 403 || error.status === 404) {
      return 'このアプリから見えない場所です。Notionでそのページを開き、右上の「…」→「接続」を確かめてください。';
    }
    if (error.status === 429 || error.status >= 500) {
      return 'Notionが混み合っています。少し待ってから、もう一度お試しください。';
    }
    // The rest is about this particular request, so Notion's words help most.
    return `Notionに断られました（${error.detail}）`;
  }
  if (error instanceof AiError) return describeAiError(error);
  const detail = error instanceof Error ? error.message : String(error);
  return `少し待ってから、もう一度お試しください。（${detail}）`;
}
