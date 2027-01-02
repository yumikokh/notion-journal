// Returns whether the caller has a Google refresh token stored. Used by the Settings
// screen to show the connection state without revealing token bytes.

import { handleOptions, json } from '../_shared/cors.ts';
import { resolveUserId } from '../_shared/auth.ts';
import { getStoredOAuth, OAuthStoreError } from '../_shared/google.ts';

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;
  // Allow both GET and POST so the Supabase JS client (which always uses POST)
  // and curl/GET probes both work.
  if (req.method !== 'GET' && req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const userId = await resolveUserId(req);
    const row = userId ? await getStoredOAuth(userId) : null;
    if (!row) return json({ connected: false });
    return json({
      connected: true,
      scope: row.scope,
      connectedAt: row.connected_at,
    });
  } catch (err) {
    if (err instanceof OAuthStoreError) return json({ error: err.message }, 500);
    return json({ error: String(err) }, 500);
  }
});
