/** Journal texts as they are read, without the marks of the format they are kept in. */

import { withoutFiles } from '@/features/ai/without-files';
import { parseBody } from '@/features/today/post';

export function joinTexts(texts: string[]): string {
  return texts
    .map((text) => text.trim())
    .filter((text) => text !== '')
    .join('\n');
}

/** Where escaped characters wait, out of the way, while the marks are removed. */
const ASIDE = 0xe000;

/** Notion's markdown as plain text. */
export function plainText(markdown: string): string {
  return withoutFiles(markdown)
    .replace(/\\([!-/:-@[-`{-~])/g, (_, char: string) =>
      String.fromCharCode(ASIDE + char.charCodeAt(0)),
    )
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^<>]*>/gi, '')
    .replace(/\[([^[\]]*)\]\([^()\s]*(?:\([^()\s]*\)[^()\s]*)*\)/g, '$1')
    .replace(/[ \t]*\{(?:color|toggle)="[^{}]*\}/g, '')
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+(?:\[[ xX]\][ \t]+)?|\d+\.[ \t]+)/gm, '')
    .replace(/^[ \t]*(?:-{3,}|```.*)$/gm, '')
    .replace(/\*+|~~|`/g, '')
    .replace(/[\ue000-\ue07f]/g, (char) => String.fromCharCode(char.charCodeAt(0) - ASIDE));
}

/** The body of a page: its posts, then whatever else is written there. */
export function bodyText(markdown: string): string {
  const { posts, rest } = parseBody(markdown);
  return joinTexts([...posts.map((post) => post.text), plainText(rest)]);
}
