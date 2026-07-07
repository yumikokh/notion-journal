// Exchange a Notion public-integration OAuth authorization code for an
// access token and persist it in `public.notion_connections`.
//
// Unlike Google, Notion's OAuth does not support PKCE — the client secret
// is sent directly via HTTP Basic auth (server-side only; never shipped
// to the device).

import { handleOptions, json } from '../_shared/cors.ts';
import { resolveUserId } from '../_shared/auth.ts';
import { upsertNotionConnection } from '../_shared/notion-connection.ts';
import { StoreError } from '../_shared/supabase-admin.ts';

const NOTION_TOKEN_URL = 'https://api.notion.com/v1/oauth/token';

type Body = {
  code?: string;
  redirectUri?: string;
};

type TokenResponse = {
  access_token?: string;
  workspace_id?: string;
  workspace_name?: string;
  bot_id?: string;
};

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await resolveUserId(req);
  if (!userId) return json({ error: 'sign-in required' }, 401);

  const clientId = Deno.env.get('NOTION_OAUTH_CLIENT_ID');
  const clientSecret = Deno.env.get('NOTION_OAUTH_CLIENT_SECRET');
  if (!clientId || !clientSecret) {
    return json({ error: 'NOTION_OAUTH_CLIENT_ID/SECRET not set' }, 500);
  }

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body?.code || !body.redirectUri) {
    return json({ error: 'code, redirectUri are required' }, 400);
  }

  try {
    const basic = btoa(`${clientId}:${clientSecret}`);
    const res = await fetch(NOTION_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code: body.code,
        redirect_uri: body.redirectUri,
      }),
    });
    if (!res.ok) {
      return json(
        { error: `Notion token exchange failed (${res.status})`, detail: await res.text() },
        502,
      );
    }
    const data = (await res.json()) as TokenResponse;
    if (!data.access_token) {
      return json({ error: 'Notion token exchange returned no access_token' }, 502);
    }

    await upsertNotionConnection({
      userId,
      accessToken: data.access_token,
      authType: 'oauth',
      workspaceId: data.workspace_id ?? null,
      workspaceName: data.workspace_name ?? null,
      botId: data.bot_id ?? null,
    });

    return json({ ok: true, workspaceName: data.workspace_name ?? null });
  } catch (err) {
    if (err instanceof StoreError) return json({ error: err.message }, 500);
    return json({ error: String(err) }, 500);
  }
});
