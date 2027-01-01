/**
 * How the user wants the AI to write, for a day and a week alike. Each feature
 * turns it into instructions of its own. Left as it is, the instructions stay
 * word for word the ones that were measured on a phone.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AiProvider } from '@/lib/ai-error';

export const TONES = ['polite', 'plain', 'casual'] as const;
export const LENGTHS = ['short', 'long'] as const;
export type Tone = (typeof TONES)[number];
export type Length = (typeof LENGTHS)[number];

export type WritingStyle = {
  /** null: whatever suits the text, which is plain for a day and polite for a week. */
  tone: Tone | null;
  /** null: in between. */
  length: Length | null;
  /** Anything else, in the user's own words. */
  wish: string;
};

export const DEFAULT_STYLE: WritingStyle = { tone: null, length: null, wish: '' };

/** Enough for a few wishes, and little next to the journal it goes with. */
export const MAX_WISH_LENGTH = 200;

const KEY = 'nikki.writing_style';

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  values.find((candidate) => candidate === value) ?? null;

export async function loadWritingStyle(): Promise<WritingStyle> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const stored = (raw ? JSON.parse(raw) : {}) as Partial<Record<keyof WritingStyle, unknown>>;
    return {
      tone: oneOf(TONES, stored.tone),
      length: oneOf(LENGTHS, stored.length),
      wish: typeof stored.wish === 'string' ? stored.wish.slice(0, MAX_WISH_LENGTH) : '',
    };
  } catch {
    return DEFAULT_STYLE;
  }
}

export async function saveWritingStyle(style: WritingStyle): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(style));
}

/**
 * The part of a style the AI can follow. Measured on a phone, its own model
 * wrote no more when asked for detail, mostly ignored a chatty tone, and took
 * a wish ("always mention what I ate") for something that had happened.
 */
export function usableStyle(style: WritingStyle, provider: AiProvider): WritingStyle {
  if (provider === 'claude') return style;
  return {
    tone: style.tone === 'casual' ? null : style.tone,
    length: style.length === 'long' ? null : style.length,
    wish: '',
  };
}

/** Goes last, where a small model heeds it most. Empty without a wish. */
export function wishInstructions({ wish }: WritingStyle): string {
  const text = wish.trim();
  return text
    ? `

## 本人の希望

書き方について、本人から次の希望がある。上の書き方と合わないときは、こちらに従う。ただし、日記に書かれていないことは足さない。

${text}`
    : '';
}
