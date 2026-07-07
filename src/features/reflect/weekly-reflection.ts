/**
 * App-side type + mapping for a weekly reflection stored in the Notion
 * "↩️ Reflection DB" — a KPT-style retrospective DB shared by Weekly and
 * Monthly entries through its `Type` select.
 *
 * Notion property → app field:
 *   よかったこと (rich_text)    → good      (Keep)
 *   よくなかったこと (rich_text) → problem   (Problem)
 *   トライできること (rich_text) → tryNext   (Try)
 *   次の具体目標 (rich_text)    → nextGoal  (Next focus)
 *   Date (date)                → date
 *   Type (select: "Weekly")    → fixed; this app reads/writes Weekly only
 *   Name (title)               → page title (set to the week label on create)
 *   Page body (markdown)       → bodyMarkdown
 *
 * 充電/放電ログは Daily 本文（Moment / 自由記述）の役割なので、この型には
 * 含めない。Weekly は分析的なふりかえりに専念する。
 *
 * Sync model (established for #16 v2 — read the comment on `hasSavedReflection`
 * too):
 *   - The four rich_text properties are the reflection's "conclusion" — owned
 *     by the user, editable in the app.
 *   - The page body is the AI's full analysis report — replaced wholesale on
 *     AI save, read-only in the app (edits made directly in Notion show up
 *     next time the page is fetched).
 */

import type { NotionPage, NotionRichText } from '@/features/notion/types';

/** Notion column name for each app field. Single source of truth. */
export const REFLECTION_PROPERTY_NAMES = {
  name: 'Name',
  date: 'Date',
  type: 'Type',
  good: 'よかったこと',
  problem: 'よくなかったこと',
  tryNext: 'トライできること',
  nextGoal: '次の具体目標',
} as const;

/** The `Type` select value this app reads and writes. */
export const REFLECTION_TYPE_WEEKLY = 'Weekly';

export type WeeklyReflection = {
  /** null when no Weekly page exists for the week yet. */
  notionPageId: string | null;
  /** Monday of the week, YYYY-MM-DD (range start used for the query). */
  weekStart: string;
  /** Sunday of the week, YYYY-MM-DD (range end, inclusive). */
  weekEnd: string;
  /** Actual `Date` on the Notion page; null when no page exists yet. */
  date: string | null;
  good: string; // よかったこと
  problem: string; // よくなかったこと
  tryNext: string; // トライできること
  nextGoal: string; // 次の具体目標
  /**
   * The Notion page body as markdown (the full saved AI analysis). This is
   * the AI's full report; the app renders it read-only so edits made
   * directly in Notion show up. Empty when no page exists or the page has
   * no body yet.
   */
  bodyMarkdown: string;
};

function richTextToString(rt: NotionRichText[] | undefined): string {
  if (!rt || rt.length === 0) return '';
  return rt.map((r) => r.plain_text).join('');
}

function richTextPayload(text: string): { rich_text: { text: { content: string } }[] } {
  return { rich_text: text ? [{ text: { content: text } }] : [] };
}

/** Empty reflection used when no Notion page exists for the week yet. */
export function emptyWeeklyReflection(weekStart: string, weekEnd: string): WeeklyReflection {
  return {
    notionPageId: null,
    weekStart,
    weekEnd,
    date: null,
    good: '',
    problem: '',
    tryNext: '',
    nextGoal: '',
    bodyMarkdown: '',
  };
}

/** Widened REFLECTION_PROPERTY_NAMES shape: same keys, arbitrary column names. */
export type ReflectionPropertyNameMap = Record<keyof typeof REFLECTION_PROPERTY_NAMES, string>;

/**
 * Convert a Notion Reflection page (its rich_text properties) to the
 * app-side weekly reflection. Returns an empty reflection if `page` is null.
 * `names` lets a user-configured mapping override the legacy hardcoded
 * property names.
 */
export function notionPageToWeeklyReflection(
  page: NotionPage | null,
  weekStart: string,
  weekEnd: string,
  bodyMarkdown = '',
  names: ReflectionPropertyNameMap = REFLECTION_PROPERTY_NAMES,
): WeeklyReflection {
  if (!page) return emptyWeeklyReflection(weekStart, weekEnd);

  const props = page.properties;
  const readText = (key: string): string => {
    const prop = props[key];
    return prop?.type === 'rich_text' ? richTextToString(prop.rich_text) : '';
  };
  const dateProp = props[names.date];
  const date = dateProp?.type === 'date' ? dateProp.date?.start ?? null : null;

  return {
    notionPageId: page.id,
    weekStart,
    weekEnd,
    date,
    good: readText(names.good),
    problem: readText(names.problem),
    tryNext: readText(names.tryNext),
    nextGoal: readText(names.nextGoal),
    bodyMarkdown,
  };
}

export type NotionReflectionUpdate = { properties: Record<string, unknown> };

/**
 * Build the Notion property payload for the four reflection fields.
 * Name/Date/Type are owned by the Edge Function (set on create, left alone
 * on update), so they are intentionally not included here. A blank field
 * maps to an empty rich_text array, which clears the cell in Notion.
 */
export function reflectionToNotionUpdate(
  r: WeeklyReflection,
  names: ReflectionPropertyNameMap = REFLECTION_PROPERTY_NAMES,
): NotionReflectionUpdate {
  return {
    properties: {
      [names.good]: richTextPayload(r.good),
      [names.problem]: richTextPayload(r.problem),
      [names.tryNext]: richTextPayload(r.tryNext),
      [names.nextGoal]: richTextPayload(r.nextGoal),
    },
  };
}

/**
 * True when a Weekly page exists in Notion for this week AND it carries at
 * least one non-empty reflection field OR a non-empty body. Used by the
 * Reflect screen to show the saved reflection (and skip a wasted
 * re-analysis) when reopening a week. The body counts too since a page can
 * hold a full AI analysis with the four conclusion fields still blank.
 */
export function hasSavedReflection(r: WeeklyReflection): boolean {
  return (
    r.notionPageId !== null &&
    (r.bodyMarkdown.trim() !== '' ||
      r.good !== '' ||
      r.problem !== '' ||
      r.tryNext !== '' ||
      r.nextGoal !== '')
  );
}
