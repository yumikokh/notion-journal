/** Why an AI gave no answer, whichever one was asked. */

/** The model on the phone, or Claude with the user's own API key. */
export type AiProvider = 'device' | 'claude';

export type AiErrorCode =
  | 'tooLong'
  | 'refused'
  | 'busy'
  | 'unavailable'
  | 'failed'
  // Only Claude, which has to be reached and paid for:
  | 'offline'
  | 'badKey'
  | 'noCredit'
  | 'rejected';

export class AiError extends Error {
  constructor(
    readonly provider: AiProvider,
    readonly code: AiErrorCode,
    readonly detail: string,
  ) {
    super(`AI (${provider}) ${code}: ${detail}`);
    this.name = 'AiError';
  }
}

export function isTooLong(error: unknown): boolean {
  return error instanceof AiError && error.code === 'tooLong';
}

/** Asking again can't help until the user has done something about it. */
export function needsUser(error: unknown): error is AiError {
  return error instanceof AiError && ['badKey', 'noCredit', 'rejected'].includes(error.code);
}

/**
 * The same text would end the same way. Claude charges for an answer that
 * can't be used as well, so that isn't tried again by itself either.
 */
export function isHopeless(error: unknown): boolean {
  if (!(error instanceof AiError)) return false;
  return (
    error.code === 'refused' ||
    error.code === 'tooLong' ||
    (error.provider === 'claude' && error.code === 'failed')
  );
}
