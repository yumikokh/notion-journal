/**
 * App-side types for the user's Notion journal, plus the minimal Notion API
 * shapes the app reads. Defined locally so the official `@notionhq/client`
 * types don't end up in the device bundle.
 *
 * Column names are never hardcoded here: which Notion property backs which
 * app field comes from the user's mapping (see mapping-config.ts), and a
 * field without a mapped column is simply absent from the UI.
 */

import type { Feeling } from '@/features/journal/feelings';
import type { Post } from '@/features/today/post';

/** Notion's fixed `select` palette; mapped to theme colors in `colors.ts`. */
export type NotionSelectColor =
  | 'default'
  | 'gray'
  | 'brown'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'red';

export type PageIcon = { type: 'emoji'; emoji: string } | { type: 'external'; url: string };

/** One day's entry with its page body — what the 今日 tab and day view read. */
export type TodayEntrySnapshot = {
  notionPageId: string | null; // null when no entry exists for the date yet
  date: string; // YYYY-MM-DD
  feeling: Feeling | null;
  /** Notion select color for the current feeling; null when no feeling set. */
  feelingColor: NotionSelectColor | null;
  /** Page icon as set in Notion (emoji or URL); null when unset. */
  icon: PageIcon | null;
  diary: string;
  /** Checkbox state by habit key; only mapped habits are present. */
  habits: Record<string, boolean>;
  /** Pages linked through the mapped tasks relation. */
  taskIds: string[];
  bodyMarkdown: string;
  /** The posts themselves, when the journal is on this device; in Notion they are in the body. */
  storedPosts?: (Post & { id: string })[];
  coverUrl: string | null; // page cover image URL (Notion-hosted or external)
};

/** One day as the calendar / list need it — no page body. */
export type MonthEntry = {
  pageId: string;
  date: string;
  feeling: string | null;
  feelingColor: NotionSelectColor | null;
  icon: PageIcon | null;
  habits: Record<string, boolean>;
  taskIds: string[];
  diary: string;
  coverUrl: string | null;
};

// --- Notion API shapes ------------------------------------------------------

export type NotionRichText = { plain_text: string };

export type NotionProperty =
  | { type: 'title'; title: NotionRichText[] }
  | { type: 'rich_text'; rich_text: NotionRichText[] }
  | { type: 'select'; select: { name: string; color?: NotionSelectColor } | null }
  | { type: 'status'; status: { name: string } | null }
  | { type: 'checkbox'; checkbox: boolean }
  | { type: 'relation'; relation: { id: string }[] }
  | { type: 'date'; date: { start: string } | null };

/** Notion page icon shape — emoji or URL. */
export type NotionIcon =
  | { type: 'emoji'; emoji: string }
  | { type: 'external'; external: { url: string } }
  | { type: 'file'; file: { url: string } };

/** Notion cover shape — varies by how the image was attached. */
export type NotionCover =
  | { type: 'external'; external: { url: string } }
  | { type: 'file'; file: { url: string; expiry_time?: string } }
  | { type: 'file_upload'; file_upload: { id: string; url?: string } };

export type NotionPage = {
  id: string;
  url?: string;
  /** ISO 8601, both rounded down to the minute. */
  created_time?: string;
  last_edited_time?: string;
  properties: Record<string, NotionProperty>;
  cover?: NotionCover | null;
  icon?: NotionIcon | null;
};
