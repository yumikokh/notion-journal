// GET the date of the earliest 2026/Daily entry.
// Returns: { earliest: string | null } — YYYY-MM-DD, or null when the DB
// has no dated entries yet.
//
// Backs the app's week/month pickers: instead of an arbitrary rolling
// window (e.g. "the last 104 weeks"), their range starts at the first day
// the user actually journaled.

import { handleOptions, json } from '../_shared/cors.ts';
import { NOTION_NOT_CONNECTED_ERROR, resolveNotionAuth } from '../_shared/notion-connection.ts';
import { resolveDailyConfig, type RequestNotionConfig } from '../_shared/notion-config.ts';
import { NotionClient, NotionError } from '../_shared/notion.ts';

type QueryResponse = {
  results?: { properties?: Record<string, { date?: { start?: string } } | undefined> }[];
};

type Body = { config?: RequestNotionConfig };

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await resolveNotionAuth(req);
  if (!auth) return json({ error: NOTION_NOT_CONNECTED_ERROR }, 401);

  const body = (await req.json().catch(() => null)) as Body | null;
  const daily = resolveDailyConfig(body?.config);
  const notion = new NotionClient(auth.token);

  try {
    const query = await notion.queryDataSource<QueryResponse>(
      daily.dataSourceId,
      { property: daily.properties.date, date: { is_not_empty: true } },
      { pageSize: 1, sorts: [{ property: daily.properties.date, direction: 'ascending' }] },
    );
    const start = query.results?.[0]?.properties?.[daily.properties.date]?.date?.start;
    return json({ earliest: start ? start.slice(0, 10) : null });
  } catch (err) {
    if (err instanceof NotionError) {
      const status = err.status === 401 || err.status === 404 ? err.status : 502;
      return json({ error: err.message }, status);
    }
    return json({ error: String(err) }, 500);
  }
});
