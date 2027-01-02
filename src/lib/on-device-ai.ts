/**
 * Apple's on-device language model (modules/on-device-ai). What is written
 * here stays on the phone: there is no server, no key and no usage fee.
 *
 * It needs iOS 26 and Apple Intelligence, which not every phone has.
 */

import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { AiError, type AiErrorCode } from './ai-error';

/** `notEnabled` and `notReady` can change; `unsupported` never does. */
export type AiAvailability = 'available' | 'notEnabled' | 'notReady' | 'unsupported';

/** The codes the native module reports. */
const ERROR_CODES: AiErrorCode[] = ['tooLong', 'refused', 'busy', 'unavailable', 'failed'];

type OnDeviceAiModule = {
  getAvailability(): AiAvailability;
  generate(instructions: string, prompt: string): Promise<string>;
};

const native = requireOptionalNativeModule<OnDeviceAiModule>('OnDeviceAi');

function toAiError(error: unknown): AiError {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  const known = ERROR_CODES.find((candidate) => candidate === code) ?? 'failed';
  return new AiError('device', known, String(message ?? error));
}

export function getDeviceAiAvailability(): AiAvailability {
  return native?.getAvailability() ?? 'unsupported';
}

function subscribeToForeground(onChange: () => void): () => void {
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') onChange();
  });
  return () => sub.remove();
}

/** Read again on every return to the app, as the user may have just turned it on. */
export function useDeviceAiAvailability(): AiAvailability {
  return useSyncExternalStore(subscribeToForeground, getDeviceAiAvailability);
}

/** One request. Nothing is remembered between calls. */
export async function askDevice(instructions: string, prompt: string): Promise<string> {
  if (!native) throw new AiError('device', 'unavailable', 'not in this build');
  let text: string;
  try {
    text = await native.generate(instructions, prompt);
  } catch (error) {
    throw toAiError(error);
  }
  if (text.trim() === '') throw new AiError('device', 'failed', 'empty answer');
  return text.trim();
}
