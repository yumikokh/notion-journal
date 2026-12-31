/**
 * Apple's on-device language model (modules/on-device-ai). What is written
 * here stays on the phone: there is no server, no key and no usage fee.
 *
 * It needs iOS 26 and Apple Intelligence, so everything built on it is
 * optional and hides when `useAiAvailability()` isn't "available".
 */

import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

/** `notEnabled` and `notReady` can change; `unsupported` never does. */
export type AiAvailability = 'available' | 'notEnabled' | 'notReady' | 'unsupported';

export type AiErrorCode = 'tooLong' | 'refused' | 'busy' | 'unavailable' | 'failed';

const ERROR_CODES: AiErrorCode[] = ['tooLong', 'refused', 'busy', 'unavailable', 'failed'];

type OnDeviceAiModule = {
  getAvailability(): AiAvailability;
  generate(instructions: string, prompt: string): Promise<string>;
};

const native = requireOptionalNativeModule<OnDeviceAiModule>('OnDeviceAi');

export class OnDeviceAiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    detail: string,
  ) {
    super(`On-device AI ${code}: ${detail}`);
    this.name = 'OnDeviceAiError';
  }
}

function toAiError(error: unknown): OnDeviceAiError {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  const known = ERROR_CODES.find((candidate) => candidate === code) ?? 'failed';
  return new OnDeviceAiError(known, String(message ?? error));
}

export function getAiAvailability(): AiAvailability {
  return native?.getAvailability() ?? 'unsupported';
}

function subscribeToForeground(onChange: () => void): () => void {
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') onChange();
  });
  return () => sub.remove();
}

/** Read again on every return to the app, as the user may have just turned it on. */
export function useAiAvailability(): AiAvailability {
  return useSyncExternalStore(subscribeToForeground, getAiAvailability);
}

/** One request. Nothing is remembered between calls. */
export async function generate(instructions: string, prompt: string): Promise<string> {
  if (!native) throw new OnDeviceAiError('unavailable', 'not in this build');
  let text: string;
  try {
    text = await native.generate(instructions, prompt);
  } catch (error) {
    throw toAiError(error);
  }
  if (text.trim() === '') throw new OnDeviceAiError('failed', 'empty answer');
  return text.trim();
}

export function isTooLong(error: unknown): boolean {
  return error instanceof OnDeviceAiError && error.code === 'tooLong';
}

const MIN_SPLIT_LENGTH = 200;

/** Cut near the middle, between lines when there is a break to cut at. */
export function splitInHalf(text: string): [string, string] | null {
  if (text.length < MIN_SPLIT_LENGTH) return null;
  const middle = Math.floor(text.length / 2);
  const breaks = [text.lastIndexOf('\n', middle), text.indexOf('\n', middle)].filter((i) => i > 0);
  const nearest = breaks.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  const cut = nearest !== undefined && nearest < text.length - 1 ? nearest : middle;
  const first = text.slice(0, cut).trim();
  const second = text.slice(cut).trim();
  return first && second ? [first, second] : null;
}

/**
 * Summarize text of any length. What doesn't fit the model at once is
 * summarized in halves, and those summaries are summarized together.
 */
export async function summarizeText(instructions: string, text: string): Promise<string> {
  try {
    return await generate(instructions, text);
  } catch (error) {
    const halves = isTooLong(error) ? splitInHalf(text) : null;
    if (!halves) throw error;
    // One at a time: the phone runs a single model.
    const first = await summarizeText(instructions, halves[0]);
    const second = await summarizeText(instructions, halves[1]);
    const joined = `${first}\n${second}`;
    // The user's own instructions may not shorten anything; don't go round forever.
    if (joined.length >= text.length) throw error;
    return summarizeText(instructions, joined);
  }
}
