// Lists the Notion data sources the connected token can see, for the
// mapping-setup screen's data source picker.

import { handleOptions, json } from '../_shared/cors.ts';
import { NOTION_NOT_CONNECTED_ERROR, resolveNotionAuth } from '../_shared/notion-connection.ts';
import { NotionClient, NotionError } from '../_shared/notion.ts';

const PAGE_SIZE = 100;
// Guard against runaway pagination — 5 pages × 100 covers a few hundred
// data sources, comfortably more than any real workspace has.
const MAX_PAGES = 5;

type RichTextItem = { plain_text?: string };
type SearchResult = { id: string; title?: RichTextItem[] };
type SearchResponse = {
  results?: SearchResult[];
  has_more?: boolean;
  next_cursor?: string | null;
};

function titleToString(title: RichTextItem[] | undefined): string {
  const joined = (title ?? []).map((t) => t.plain_text ?? '').join('');
  return joined.length > 0 ? joined : '(無題)';
}

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await resolveNotionAuth(req);
  if (!auth) return json({ error: NOTION_NOT_CONNECTED_ERROR }, 401);

  const notion = new NotionClient(auth.token);

  try {
    const dataSources: { id: string; title: string }[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < MAX_PAGES; i++) {
      const res = await notion.search<SearchResponse>(
        { property: 'object', value: 'data_source' },
        { pageSize: PAGE_SIZE, startCursor: cursor },
      );
      for (const result of res.results ?? []) {
        dataSources.push({ id: result.id, title: titleToString(result.title) });
      }
      if (!res.has_more || !res.next_cursor) break;
      cursor = res.next_cursor;
    }
    return json({ dataSources });
  } catch (err) {
    if (err instanceof NotionError) {
      const status = err.status === 401 || err.status === 404 ? err.status : 502;
      return json({ error: err.message }, status);
    }
    return json({ error: String(err) }, 500);
  }
});
