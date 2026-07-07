// Fetches a Notion data source's schema (title + properties) for the
// mapping-setup screen's property picker.

import { handleOptions, json } from '../_shared/cors.ts';
import { NOTION_NOT_CONNECTED_ERROR, resolveNotionAuth } from '../_shared/notion-connection.ts';
import { NotionClient, NotionError } from '../_shared/notion.ts';

type RichTextItem = { plain_text?: string };
type DataSourceResponse = {
  id: string;
  title?: RichTextItem[];
  properties?: Record<string, { type?: string }>;
};

type Body = { dataSourceId?: string };

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await resolveNotionAuth(req);
  if (!auth) return json({ error: NOTION_NOT_CONNECTED_ERROR }, 401);

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body?.dataSourceId) return json({ error: 'dataSourceId is required' }, 400);

  const notion = new NotionClient(auth.token);

  try {
    const dataSource = await notion.getDataSource<DataSourceResponse>(body.dataSourceId);
    const title = (dataSource.title ?? []).map((t) => t.plain_text ?? '').join('');
    const properties = Object.entries(dataSource.properties ?? {}).map(([name, prop]) => ({
      name,
      type: prop.type ?? 'unknown',
    }));
    return json({ id: dataSource.id, title, properties });
  } catch (err) {
    if (err instanceof NotionError) {
      const status = err.status === 401 || err.status === 404 ? err.status : 502;
      return json({ error: err.message }, status);
    }
    return json({ error: String(err) }, 500);
  }
});
