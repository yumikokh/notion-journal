/** Asks whichever AI the user chose. Everything AI in the app goes through here. */

import { AiError, isTooLong } from '@/lib/ai-error';
import {
  askDevice,
  getDeviceAiAvailability,
  useDeviceAiAvailability,
  type AiAvailability,
} from '@/lib/on-device-ai';

import { askClaude } from './claude-client';
import { loadClaudeKey } from './claude-key';
import { aiProvider, useAiProvider } from './provider';
import { loadWritingStyle, usableStyle, type WritingStyle } from './writing-style';

/** Claude counts as available: when it can't be reached, the error says why. */
export async function loadAiAvailability(): Promise<AiAvailability> {
  return (await aiProvider.load()) === 'claude' ? 'available' : getDeviceAiAvailability();
}

/** Everything built on AI is optional and hides unless this is "available". */
export function useAiAvailability(): AiAvailability {
  const onDevice = useDeviceAiAvailability();
  return useAiProvider() === 'claude' ? 'available' : onDevice;
}

/** How to write, as far as the chosen AI can follow it. */
export async function loadStyleForAi(): Promise<WritingStyle> {
  return usableStyle(await loadWritingStyle(), await aiProvider.load());
}

/**
 * Notion writes pictures and files into a page's text as links that anyone
 * can open for a while. Settings promise that those are not sent.
 */
export function withoutFiles(markdown: string): string {
  return markdown
    // File names may have brackets of their own, as in "photo (1).jpg".
    .replace(/!\[(?:\\.|[^\]\\])*\]\((?:[^()\s]|\([^()\s]*\))*\)/g, '')
    .replace(/<(file|video|audio|pdf)\b[^>]*>[\s\S]*?<\/\1>/g, '')
    .replace(/<unknown\b[^>]*>/g, '');
}

/** One request. Nothing is remembered between calls. */
export async function generate(instructions: string, prompt: string): Promise<string> {
  if ((await aiProvider.load()) === 'device') return askDevice(instructions, prompt);
  const key = await loadClaudeKey();
  if (!key) throw new AiError('claude', 'badKey', 'no key');
  const text = withoutFiles(prompt).trim();
  if (text === '') throw new AiError('claude', 'refused', 'nothing but files');
  return askClaude(key, instructions, text);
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
