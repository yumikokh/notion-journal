// GET today's Notion 2026/Daily entry by date (YYYY-MM-DD).
// Returns: { page: NotionPage | null, bodyMarkdown: string }
//
// The data source + property names come from `resolveDailyConfig`
// (per-request `body.config`, falling back to env / legacy defaults).
// The page body is fetched via Notion's first-class markdown endpoint,
// not by walking children blocks.

import { handleOptions, json } from '../_shared/cors.ts';
import { NOTION_NOT_CONNECTED_ERROR, resolveNotionAuth } from '../_shared/notion-connection.ts';
import { resolveDailyConfig, type RequestNotionConfig } from '../_shared/notion-config.ts';
import { NotionClient, NotionError } from '../_shared/notion.ts';

type QueryResponse = { results?: { id: string }[] };
type Body = { date?: string; config?: RequestNotionConfig };

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await resolveNotionAuth(req);
  if (!auth) return json({ error: NOTION_NOT_CONNECTED_ERROR }, 401);

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body?.date || typeof body.date !== 'string') {
    return json({ error: 'date (YYYY-MM-DD) is required' }, 400);
  }

  const daily = resolveDailyConfig(body.config);
  const notion = new NotionClient(auth.token);

  try {
    const query = await notion.queryDataSource<QueryResponse>(daily.dataSourceId, {
      property: daily.properties.date,
      date: { equals: body.date },
    });
    const page = query.results?.[0] ?? null;

    let bodyMarkdown = '';
    if (page) {
      const md = await notion.getPageMarkdown(page.id);
      bodyMarkdown = md.markdown;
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
