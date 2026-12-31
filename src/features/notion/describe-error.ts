import { OnDeviceAiError, type AiErrorCode } from '@/lib/on-device-ai';

import { NotionApiError, NotionNetworkError } from './client';
import { NotionNotReadyError } from './session';

const AI_MESSAGES: Record<AiErrorCode, string> = {
  tooLong: '文章が長すぎて、iPhoneのAIでは扱えませんでした。',
  refused: 'この内容は、iPhoneのAIでは扱えませんでした。',
  busy: 'iPhoneのAIが混み合っています。少し待ってから、もう一度お試しください。',
  unavailable: 'iPhoneのAIの準備ができていません。少し待ってから、もう一度お試しください。',
  failed: 'うまく書けませんでした。もう一度お試しください。',
};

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
  if (error instanceof OnDeviceAiError) return AI_MESSAGES[error.code];
  const detail = error instanceof Error ? error.message : String(error);
  return `少し待ってから、もう一度お試しください。（${detail}）`;
}
