/**
 * The format of a post inside a day's Notion page.
 *
 * Every post is one paragraph appended to the end of the page:
 *
 *   **10:32** (^^) text of the post
 *
 * The time and the mood are both readable in Notion as they are, and
 * anything else on the page (free writing, AI notes, images…) is left to
 * itself: it isn't part of the timeline and is never rewritten.
 */

import { FEELINGS, type Feeling } from '@/features/journal/feelings';
import { chunkText } from '@/features/notion/mapping';

export type Post = {
  /** `HH:MM`, or `追記` for something added to a day that is already over. */
  time: string;
  feeling: Feeling | null;
  text: string;
};

/** Label for posts added after the fact, when the clock would be misleading. */
export const LATE_POST_LABEL = '追記';

const POST_MARKER = /^\*\*(\d{1,2}:\d{2}|追記)\*\*\s*(.*)$/;
const LINE_BREAK_TAG = /<br\s*\/?>/gi;
/** Markdown may backslash-escape any ASCII punctuation (CommonMark 2.4). */
const ESCAPED_PUNCTUATION = /\\([!-/:-@[-`{-~])/g;
/** Lines that start a block of their own and so can't continue a post. */
const OTHER_BLOCK = /^(#{1,6}\s|[-*+]\s|\d+\.\s|>|---|```|\||!\[|<)/;

/** Format a Date as the `HH:MM` label used in posts. */
export function formatTimeLabel(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function unescape(markdown: string): string {
  return markdown.replace(LINE_BREAK_TAG, '\n').replace(ESCAPED_PUNCTUATION, '$1');
}

function splitFeeling(content: string): { feeling: Feeling | null; text: string } {
  const text = content.trim();
  const feeling = FEELINGS.find(
    (f) => text === f || text.startsWith(`${f} `) || text.startsWith(`${f}\n`),
  );
  return feeling
    ? { feeling, text: text.slice(feeling.length).trim() }
    : { feeling: null, text };
}

function toPost(time: string, content: string): Post {
  return { time: time.padStart(time.includes(':') ? 5 : 0, '0'), ...splitFeeling(unescape(content)) };
}

/**
 * Split a page body into its posts and everything else.
 *
 * Plain lines directly under a post still belong to it — that is how
 * multi-line posts were stored before they became a single paragraph.
 */
export function parseBody(bodyMarkdown: string): { posts: Post[]; rest: string } {
  const drafts: { time: string; lines: string[] }[] = [];
  const rest: string[] = [];
  let open: { time: string; lines: string[] } | null = null;

  for (const line of bodyMarkdown.split('\n')) {
    const match = line.match(POST_MARKER);
    if (match) {
      open = { time: match[1], lines: [match[2]] };
      drafts.push(open);
    } else if (open && line.trim() !== '' && !OTHER_BLOCK.test(line.trim())) {
      open.lines.push(line.trim());
    } else {
      open = null;
      rest.push(line);
    }
  }
  return {
    posts: drafts.map((draft) => toPost(draft.time, draft.lines.join('\n'))),
    rest: rest.join('\n').trim(),
  };
}

/** The Notion paragraph block for a post. */
export function postToBlock(post: Post): Record<string, unknown> {
  const content = [post.feeling, post.text].filter(Boolean).join(' ');
  return {
    object: 'block',
    type: 'paragraph',
    paragraph: {
      rich_text: [
        { type: 'text', text: { content: post.time }, annotations: { bold: true } },
        ...chunkText(` ${content}`).map((text) => ({ type: 'text', text: { content: text } })),
      ],
    },
  };
}

/** The same post as Notion will export it — used to patch the local cache. */
export function postToMarkdown(post: Post): string {
  const content = [post.feeling, post.text].filter(Boolean).join(' ');
  return `**${post.time}** ${content.replace(/\\/g, '\\\\').replace(/\n/g, '<br>')}`;
}

export function appendPostToBody(bodyMarkdown: string, post: Post): string {
  const body = bodyMarkdown.replace(/\s+$/, '');
  const line = postToMarkdown(post);
  return body.length > 0 ? `${body}\n${line}` : line;
}

/** Comparison key that ignores escaping and whitespace differences. */
function postKey(post: Post): string {
  return `${post.time}|${post.feeling ?? ''}|${post.text}`.replace(/[\s\\]/g, '');
}

/** Whether the page already holds this post (a retry after a lost reply). */
export function bodyHasPost(bodyMarkdown: string, post: Post): boolean {
  const key = postKey(post);
  return bodyMarkdown.split('\n').some((line) => {
    const match = line.match(POST_MARKER);
    return match !== null && postKey(toPost(match[1], match[2])) === key;
  });
}

/** Post text as plain lines — what the AI summary reads. */
export function postsToText(posts: Post[]): string {
  return posts
    .map((post) => [post.time, post.feeling, post.text].filter(Boolean).join(' '))
    .join('\n');
}
