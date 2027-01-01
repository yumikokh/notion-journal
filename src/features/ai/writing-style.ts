/**
 * How the user wants the AI to write, for a day and a week alike. Each feature
 * turns it into instructions of its own. Left as it is, the instructions stay
 * word for word the ones that were measured on a phone.
 */

import { useMemo } from 'react';

import type { AiProvider } from '@/lib/ai-error';
import { StoredValue, useStoredValue } from '@/lib/stored-value';

export const TONES = ['polite', 'plain', 'casual'] as const;
export const LENGTHS = ['short', 'long'] as const;
export type Tone = (typeof TONES)[number];
export type Length = (typeof LENGTHS)[number];

export const TONE_LABELS: Record<Tone, string> = {
  polite: 'です・ます',
  plain: 'だ・である',
  casual: '話しことば',
};
export const LENGTH_LABELS: Record<Length, string> = { short: '短め', long: 'くわしく' };

export type WritingStyle = {
  /** null: whatever suits the text, which is plain for a day and polite for a week. */
  tone: Tone | null;
  /** null: in between. */
  length: Length | null;
  /** Anything else, one rule at a time, in the user's own words. */
  rules: string[];
};

export const DEFAULT_STYLE: WritingStyle = { tone: null, length: null, rules: [] };

/** Plenty to say how to write, and little next to the journal it goes with. */
export const MAX_RULES = 10;
export const MAX_RULE_LENGTH = 100;

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  values.find((candidate) => candidate === value) ?? null;

function parseRules(stored: Record<string, unknown>): string[] {
  // Before there were rules, there was one field for everything.
  const rules = Array.isArray(stored.rules) ? (stored.rules as unknown[]) : [stored.wish];
  return rules
    .filter((rule): rule is string => typeof rule === 'string' && rule.trim() !== '')
    .slice(0, MAX_RULES);
}

function parseStyle(raw: string | null): WritingStyle {
  try {
    const stored = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    return {
      tone: oneOf(TONES, stored.tone),
      length: oneOf(LENGTHS, stored.length),
      rules: parseRules(stored),
    };
  } catch {
    return DEFAULT_STYLE;
  }
}

const storedStyle = new StoredValue<string | null>('nikki.writing_style', (raw) => raw);

export async function loadWritingStyle(): Promise<WritingStyle> {
  return parseStyle(await storedStyle.load());
}

export function saveWritingStyle(style: WritingStyle): Promise<void> {
  return storedStyle.save(JSON.stringify(style));
}

/** The style, kept up to date; undefined while it is being read. */
export function useWritingStyle(): WritingStyle | undefined {
  const raw = useStoredValue(storedStyle);
  return useMemo(() => (raw === undefined ? undefined : parseStyle(raw)), [raw]);
}

/** Test helper — forget the in-memory copy between cases. */
export const resetWritingStyleCache = storedStyle.reset;

/**
 * The part of a style the AI can follow. Measured on a phone, its own model
 * wrote no more when asked for detail, mostly ignored a chatty tone, and took
 * a rule ("always mention what I ate") for something that had happened.
 */
export function usableStyle(style: WritingStyle, provider: AiProvider): WritingStyle {
  if (provider === 'claude') return style;
  return {
    tone: style.tone === 'casual' ? null : style.tone,
    length: style.length === 'long' ? null : style.length,
    rules: [],
  };
}

/** The style in a few words, as far as it is in use. */
export function describeStyle(style: WritingStyle, provider: AiProvider): string {
  const { tone, length, rules } = usableStyle(style, provider);
  const parts = [
    tone && TONE_LABELS[tone],
    length && LENGTH_LABELS[length],
    rules.length > 0 && `ルール${rules.length}件`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join('・') : 'おまかせ';
}

/** Goes last, where a small model heeds it most. Empty without any rules. */
export function ruleInstructions({ rules }: WritingStyle): string {
  if (rules.length === 0) return '';
  return `

## 本人のルール

書き方について、本人が次のルールを決めている。上の書き方と合わないときは、こちらに従う。ただし、日記に書かれていないことは足さない。

${rules.map((rule) => `- ${rule.trim().replace(/\s*\n\s*/g, ' ')}`).join('\n')}`;
}
