// GET all 2026/Daily entries for a given month (YYYY-MM).
// Returns: { entries: MonthEntry[] }
//
// Used by the Calendar screen to render per-day feeling chips. We return
// just the visual surface the calendar needs: feeling name + Notion select
// color + the page icon. Body & other properties are loaded per-day by
// `notion-today-get` when the user opens a day.
//
// Habit checkboxes are read via the config's habits mapping (app key →
// Notion property name) and returned keyed by the app-side key
// (output/book/design/english/exercise/…).

import { handleOptions, json } from '../_shared/cors.ts';
import { NOTION_NOT_CONNECTED_ERROR, resolveNotionAuth } from '../_shared/notion-connection.ts';
import { resolveDailyConfig, type RequestNotionConfig } from '../_shared/notion-config.ts';
import { NotionClient, NotionError } from '../_shared/notion.ts';

type NotionPage = {
  id: string;
  icon?: NotionIcon | null;
  cover?: NotionCover | null;
  properties?: Record<string, unknown>;
};

type NotionIcon =
  | { type: 'emoji'; emoji: string }
  | { type: 'external'; external: { url: string } }
  | { type: 'file'; file: { url: string } };

type NotionCover =
  | { type: 'external'; external: { url: string } }
  | { type: 'file'; file: { url: string } }
  | { type: 'file_upload'; file_upload: { url?: string } };

type QueryResponse = {
  results?: NotionPage[];
  has_more?: boolean;
  next_cursor?: string;
};

type MonthEntryIcon =
  | { type: 'emoji'; emoji: string }
  | { type: 'external'; url: string };

type MonthEntry = {
  pageId: string;
  date: string;
  feeling: string | null;
  feelingColor: string | null;
  icon: MonthEntryIcon | null;
  habits: Record<string, boolean>;
  diary: string;
  coverUrl: string | null;
};

function extractCoverUrl(cover: NotionCover | null | undefined): string | null {
  if (!cover) return null;
  if (cover.type === 'external') return cover.external.url;
  if (cover.type === 'file') return cover.file.url;
  if (cover.type === 'file_upload') return cover.file_upload.url ?? null;
  return null;
}

type RichTextItem = { plain_text?: string };

function richTextToString(rt: RichTextItem[] | undefined): string {
  if (!rt || rt.length === 0) return '';
  return rt.map((r) => r.plain_text ?? '').join('');
}

function normalizeIcon(icon: NotionIcon | null | undefined): MonthEntryIcon | null {
  if (!icon) return null;
  if (icon.type === 'emoji') return { type: 'emoji', emoji: icon.emoji };
  if (icon.type === 'external') return { type: 'external', url: icon.external.url };
  if (icon.type === 'file') return { type: 'external', url: icon.file.url };
  return null;
}

type Body = { yearMonth?: string; config?: RequestNotionConfig };

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await resolveNotionAuth(req);
  if (!auth) return json({ error: NOTION_NOT_CONNECTED_ERROR }, 401);

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body?.yearMonth || !/^\d{4}-\d{2}$/.test(body.yearMonth)) {
    return json({ error: 'yearMonth (YYYY-MM) is required' }, 400);
  }

  const [year, month] = body.yearMonth.split('-').map(Number);
  const firstDay = `${body.yearMonth}-01`;
  const nextMonth =
    month === 12
      ? `${year + 1}-01-01`
      : `${year}-${String(month + 1).padStart(2, '0')}-01`;

  const daily = resolveDailyConfig(body.config);
  const notion = new NotionClient(auth.token);

  try {
    const entries: MonthEntry[] = [];
    let cursor: string | undefined;

    do {
      const query: QueryResponse = await notion.queryDataSource(
        daily.dataSourceId,
        {
          and: [
            { property: daily.properties.date, date: { on_or_after: firstDay } },
            { property: daily.properties.date, date: { before: nextMonth } },
          ],
        },
        { pageSize: 100, startCursor: cursor },
      );

      for (const page of query.results ?? []) {
        const props = (page.properties ?? {}) as Record<string, unknown>;
        const dateProp = props[daily.properties.date] as
          | { date?: { start?: string } }
          | undefined;
        const feelingProp = props[daily.properties.feeling] as
          | { select?: { name?: string; color?: string } | null }
          | undefined;
        const date = dateProp?.date?.start;
        if (!date) continue;

        // Habit checkboxes: read the mapped Notion property per app key.
        // Response keys are the app-side keys (output/book/…), not the
        // Notion property names.
        const habits: Record<string, boolean> = {};
        for (const [appKey, propName] of Object.entries(daily.properties.habits)) {
          const prop = props[propName] as
            | { type?: string; checkbox?: boolean }
            | undefined;
          if (prop?.type === 'checkbox') {
            habits[appKey] = prop.checkbox === true;
          }
        }

        const diaryProp = props[daily.properties.diary] as
          | { rich_text?: RichTextItem[] }
          | undefined;

        entries.push({
          pageId: page.id,
          date,
          feeling: feelingProp?.select?.name ?? null,
          feelingColor: feelingProp?.select?.color ?? null,
          icon: normalizeIcon(page.icon ?? null),
          habits,
          diary: richTextToString(diaryProp?.rich_text),
          coverUrl: extractCoverUrl(page.cover ?? null),
        });
      }

      cursor = query.has_more ? query.next_cursor : undefined;
    } while (cursor);

    return json({ entries });
  } catch (err) {
    if (err instanceof NotionError) {
      const status = err.status === 401 || err.status === 404 ? err.status : 502;
      return json({ error: err.message }, status);
    }
    return json({ error: String(err) }, 500);
  }
});
