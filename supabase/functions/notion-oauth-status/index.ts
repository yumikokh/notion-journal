// Returns whether Notion is connected for the calling user. Used by the
// Settings screen to show the connection state without revealing token
// bytes.
//
// Falls back to reporting the legacy `NOTION_TOKEN` secret (authType
// 'env') when no per-user row exists — this only shows up for the
// original single-user dev deployment.

import { handleOptions, json } from '../_shared/cors.ts';
import { resolveUserId } from '../_shared/auth.ts';
import { getNotionConnection } from '../_shared/notion-connection.ts';
import { StoreError } from '../_shared/supabase-admin.ts';

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const userId = await resolveUserId(req);
    if (userId) {
      const row = await getNotionConnection(userId);
      if (row) {
        return json({
          connected: true,
          authType: row.auth_type,
          workspaceName: row.workspace_name,
          connectedAt: row.connected_at,
        });
      }
    }
    if (Deno.env.get('NOTION_TOKEN')) {
      return json({ connected: true, authType: 'env' });
    }
    return json({ connected: false });
  } catch (err) {
    if (err instanceof StoreError) return json({ error: err.message }, 500);
    return json({ error: String(err) }, 500);
  }
});
