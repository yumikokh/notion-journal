// Validates and stores an internal-integration Notion token pasted by the
// user — the alternative to the OAuth flow for users who prefer creating
// their own internal integration instead of installing the public one.
//
// Validation is a live `GET /v1/users/me` call: any failure (bad token,
// revoked integration, …) is surfaced as a 401 so the client can show an
// inline error instead of silently storing a broken token.

import { handleOptions, json } from '../_shared/cors.ts';
import { resolveUserId } from '../_shared/auth.ts';
import { upsertNotionConnection } from '../_shared/notion-connection.ts';
import { StoreError } from '../_shared/supabase-admin.ts';

const NOTION_VERSION = '2026-03-11';

type Body = { token?: string };

type MeResponse = {
  bot?: { workspace_name?: string };
};

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await resolveUserId(req);
  if (!userId) return json({ error: 'sign-in required' }, 401);

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body?.token) return json({ error: 'token is required' }, 400);

  try {
    const res = await fetch('https://api.notion.com/v1/users/me', {
      headers: {
        Authorization: `Bearer ${body.token}`,
        'Notion-Version': NOTION_VERSION,
      },
    });
    if (!res.ok) return json({ error: 'invalid Notion token' }, 401);

    const me = (await res.json().catch(() => null)) as MeResponse | null;
    const workspaceName = me?.bot?.workspace_name ?? null;

    await upsertNotionConnection({
      userId,
      accessToken: body.token,
      authType: 'internal',
      workspaceName,
    });

    return json({ ok: true, workspaceName });
  } catch (err) {
    if (err instanceof StoreError) return json({ error: err.message }, 500);
    return json({ error: String(err) }, 500);
  }
});
