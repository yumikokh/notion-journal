/**
 * Finding words in the journal. Everything is in memory and simply looked
 * through: a lifetime of diaries is a few megabytes, and Japanese has no
 * spaces that an index of words could go by.
 */

import type { Operation } from '@/features/outbox/outbox';
import type { JournalText } from '@/features/storage/journal-store';

import { joinTexts } from './plain-text';

/** A text with what it is compared by. */
export type SearchableText = JournalText & { folded: string };

/** Part of an excerpt; `hit` marks the words that were looked for. */
export type ExcerptPart = { text: string; hit: boolean };

/**
 * The form in which spellings that mean the same are equal: full and half
 * width, upper and lower case, katakana and hiragana.
 */
export function fold(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u30a1-\u30f6\u30fd\u30fe]/g, (char) =>
      String.fromCharCode(char.charCodeAt(0) - 0x60),
    );
}

/**
 * The ways a word may have been written, for a search that doesn't know that
 * they are the same.
 */
export function spellings(word: string): string[] {
  const plain = word.normalize('NFKC');
  const katakana = plain.replace(/[\u3041-\u3096\u309d\u309e]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) + 0x60),
  );
  return [
    ...new Set([
      word,
      plain,
      fold(plain),
      katakana,
      plain.toUpperCase(),
      plain.charAt(0).toUpperCase() + plain.slice(1).toLowerCase(),
    ]),
  ];
}

/** The words of a query; all of them have to be there. */
export function searchTerms(query: string): string[] {
  return [...new Set(fold(query).split(/\s+/).filter((term) => term !== ''))];
}

/** Lay writes that are still waiting to be sent over what was read. */
function withUnsent(texts: JournalText[], operations: Operation[]): JournalText[] {
  if (operations.length === 0) return texts;
  const byKey = new Map(texts.map((text) => [`${text.kind}/${text.date}`, text]));
  for (const operation of operations) {
    const isWeek = operation.kind === 'reflection';
    const kind = isWeek ? 'week' : 'day';
    const date = isWeek ? operation.weekStart : operation.date;
    const added =
      operation.kind === 'post'
        ? [operation.post.text]
        : operation.kind === 'day'
          ? [operation.patch.diary ?? '']
          : [...Object.values(operation.fields), operation.summary];
    const before = byKey.get(`${kind}/${date}`);
    byKey.set(`${kind}/${date}`, {
      kind,
      date,
      feeling:
        operation.kind === 'day' && operation.patch.feeling !== undefined
          ? operation.patch.feeling
          : (before?.feeling ?? null),
      // In front, so that an excerpt shows the new wording of something rewritten.
      text: joinTexts([...added, before?.text ?? '']),
    });
  }
  return [...byKey.values()];
}

/** Everything there is to search, newest first. */
export function searchableTexts(texts: JournalText[], operations: Operation[]): SearchableText[] {
  return withUnsent(texts, operations)
    .filter((text) => text.text !== '')
    .map((text) => {
      const oneLine = text.text.replace(/\s+/g, ' ');
      return { ...text, text: oneLine, folded: fold(oneLine) };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.kind.localeCompare(b.kind));
}

export function findTexts(texts: SearchableText[], terms: string[]): SearchableText[] {
  if (terms.length === 0) return [];
  return texts.filter(({ folded }) => terms.every((term) => folded.includes(term)));
}

const CHARACTER = '(?:[\\ud800-\\udbff][\\udc00-\\udfff]|[\\s\\S])';
/** Voicing marks, accents, emoji variants and skin tones belong to the character before. */
const ATTACHED = '[\\uff9e\\uff9f\\u3099\\u309a\\u0300-\\u036f\\u20e3\\ufe0e\\ufe0f]';
const WHOLE_CHARACTER = new RegExp(
  `${CHARACTER}(?:${ATTACHED}|\\ud83c[\\udffb-\\udfff]|\\u200d${CHARACTER})*`,
  'g',
);

const BEFORE = 20;
const AFTER = 70;

/** The text around the first word found, with every word in it marked. */
export function excerpt(text: string, terms: string[]): ExcerptPart[] {
  const characters = text.match(WHOLE_CHARACTER) ?? [];
  // Folding can change the length, so remember which character each unit came from.
  const origin: number[] = [];
  let folded = '';
  characters.forEach((character, index) => {
    const part = fold(character);
    for (let i = 0; i < part.length; i++) origin.push(index);
    folded += part;
  });

  const hits = new Set<number>();
  let first = Infinity;
  for (const term of terms) {
    for (let at = folded.indexOf(term); at >= 0; at = folded.indexOf(term, at + term.length)) {
      for (let i = at; i < at + term.length; i++) hits.add(origin[i]);
      first = Math.min(first, origin[at]);
    }
  }

  const start = Number.isFinite(first) ? Math.max(0, first - BEFORE) : 0;
  const end = Math.min(characters.length, (Number.isFinite(first) ? first : 0) + AFTER);
  const parts: ExcerptPart[] = [];
  const add = (piece: string, hit: boolean) => {
    const last = parts[parts.length - 1];
    if (last?.hit === hit) last.text += piece;
    else parts.push({ text: piece, hit });
  };
  if (start > 0) add('…', false);
  for (let i = start; i < end; i++) add(characters[i], hits.has(i));
  if (end < characters.length) add('…', false);
  return parts;
}
