// GET a weekly reflection from the Notion "↩️ Reflection DB" for a week.
// Returns: { page: NotionPage | null; bodyMarkdown: string }
//
// `bodyMarkdown` is the page body — the full saved AI weekly analysis
// (summary + patterns + KPT + next focus, #16). The four rich_text
// properties (good/problem/tryNext/nextGoal) are the user-owned
// "conclusion"; the body is the AI's full report and the source of truth
// for it, so edits made directly in Notion are reflected back in the app.
//
// The Reflection DB (a data source) holds KPT-style retrospectives shared
// by Weekly and Monthly entries via its `Type` select. Data source ID and
// property names come from `resolveReflectionConfig` (per-request
// `body.config`, falling back to env / legacy defaults).
//
// A week's reflection is matched by Type = weeklyType AND Date within the
// Monday→Sunday window, so it is found regardless of which day inside the
// week the page happens to be dated.
//
// 充電/放電ログは Daily 本文（Moment / 自由記述）の役割。Weekly は分析的な
// ふりかえりに専念するため、この関数は Reflection DB のみを読む。

import { handleOptions, json } from '../_shared/cors.ts';
import { NOTION_NOT_CONNECTED_ERROR, resolveNotionAuth } from '../_shared/notion-connection.ts';
import { resolveReflectionConfig, type RequestNotionConfig } from '../_shared/notion-config.ts';
import { NotionClient, NotionError } from '../_shared/notion.ts';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type QueryResponse = { results?: { id: string }[] };
type Body = { weekStart?: string; weekEnd?: string; config?: RequestNotionConfig };

/** Day after `yyyyMmDd` (UTC), used as an exclusive upper Date bound. */
function nextDay(yyyyMmDd: string): string {
  const d = new Date(`${yyyyMmDd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await resolveNotionAuth(req);
  if (!auth) return json({ error: NOTION_NOT_CONNECTED_ERROR }, 401);

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body?.weekStart || !DATE_RE.test(body.weekStart)) {
    return json({ error: 'weekStart (YYYY-MM-DD) is required' }, 400);
  }
  if (!body?.weekEnd || !DATE_RE.test(body.weekEnd)) {
    return json({ error: 'weekEnd (YYYY-MM-DD) is required' }, 400);
  }
  if (body.weekStart > body.weekEnd) {
    return json({ error: 'weekStart must be <= weekEnd' }, 400);
  }

  const reflection = resolveReflectionConfig(body.config);
  const notion = new NotionClient(auth.token);

  try {
    const query = await notion.queryDataSource<QueryResponse>(reflection.dataSourceId, {
      and: [
        {
          property: reflection.properties.type,
          select: { equals: reflection.weeklyType },
        },
        { property: reflection.properties.date, date: { on_or_after: body.weekStart } },
        { property: reflection.properties.date, date: { before: nextDay(body.weekEnd) } },
      ],
    });
    const page = query.results?.[0] ?? null;

    // Read the page body too (the full saved analysis), so Notion edits to
    // it are reflected in the app. The four properties alone can drift from
    // the body since the body is the AI's full report.
    let bodyMarkdown = '';
    if (page) {
      const md = await notion.getPageMarkdown(page.id);
      bodyMarkdown = md.markdown ?? '';
    }
    return json({ page, bodyMarkdown });
  } catch (err) {
    if (err instanceof NotionError) {
      const status = err.status === 401 || err.status === 404 ? err.status : 502;
      return json({ error: err.message }, status);
    }
    return json({ error: String(err) }, 500);
  }
});
