// List the dates of all saved weekly reflections in the Notion
// "↩️ Reflection DB" (Type = weeklyType).
// Returns: { dates: string[] } — each entry is the page's Date property
// (YYYY-MM-DD; any day inside its week — the client normalizes to the
// week's Monday).
//
// Used by the app's week picker to mark which weeks already have a saved
// reflection, without issuing one notion-weekly-get per week.

import { handleOptions, json } from '../_shared/cors.ts';
import { NOTION_NOT_CONNECTED_ERROR, resolveNotionAuth } from '../_shared/notion-connection.ts';
import { resolveReflectionConfig, type RequestNotionConfig } from '../_shared/notion-config.ts';
import { NotionClient, NotionError } from '../_shared/notion.ts';

type PageResult = {
  properties?: Record<string, { date?: { start?: string } } | undefined>;
};
type QueryResponse = {
  results?: PageResult[];
  has_more?: boolean;
  next_cursor?: string | null;
};

type Body = { config?: RequestNotionConfig };

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await resolveNotionAuth(req);
  if (!auth) return json({ error: NOTION_NOT_CONNECTED_ERROR }, 401);

  const body = (await req.json().catch(() => null)) as Body | null;
  const reflection = resolveReflectionConfig(body?.config);
  const notion = new NotionClient(auth.token);

  try {
    const dates: string[] = [];
    let cursor: string | undefined;
    // Page cap as a runaway guard — 10 × 100 weeklies ≈ 19 years of history.
    for (let i = 0; i < 10; i++) {
      const query = await notion.queryDataSource<QueryResponse>(
        reflection.dataSourceId,
        {
          property: reflection.properties.type,
          select: { equals: reflection.weeklyType },
        },
        { pageSize: 100, startCursor: cursor },
      );
      for (const page of query.results ?? []) {
        const start = page.properties?.[reflection.properties.date]?.date?.start;
        if (start) dates.push(start.slice(0, 10));
      }
      if (!query.has_more || !query.next_cursor) break;
      cursor = query.next_cursor;
    }
    return json({ dates });
  } catch (err) {
    if (err instanceof NotionError) {
      const status = err.status === 401 || err.status === 404 ? err.status : 502;
      return json({ error: err.message }, status);
    }
    return json({ error: String(err) }, 500);
  }
});
