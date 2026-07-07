// Removes the calling user's stored Notion connection (OAuth token or
// pasted internal-integration token — both live in the same table).

import { handleOptions, json } from '../_shared/cors.ts';
import { resolveUserId } from '../_shared/auth.ts';
import { deleteNotionConnection } from '../_shared/notion-connection.ts';
import { StoreError } from '../_shared/supabase-admin.ts';

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await resolveUserId(req);
  if (!userId) return json({ error: 'sign-in required' }, 401);

  try {
    await deleteNotionConnection(userId);
    return json({ ok: true });
  } catch (err) {
    if (err instanceof StoreError) return json({ error: err.message }, 500);
    return json({ error: String(err) }, 500);
  }
});
