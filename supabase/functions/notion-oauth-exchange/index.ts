// The one step of Notion's sign-in that needs the client secret: trading an
// authorization code (or a refresh token) for an access token.
//
// The token goes straight back to the device that signed in and is NOT kept
// here — this server never holds anyone's Notion credentials. Notion's OAuth
// has no PKCE, so the secret can't be avoided, only kept out of the app.

import { handleOptions, json } from '../_shared/cors.ts';

const NOTION_TOKEN_URL = 'https://api.notion.com/v1/oauth/token';

type Body = {
  code?: unknown;
  redirectUri?: unknown;
  refreshToken?: unknown;
};

type TokenResponse = {
  access_token?: string;
  refresh_token?: string | null;
  workspace_name?: string | null;
};

function grantOf(body: Body | null): Record<string, string> | null {
  if (typeof body?.refreshToken === 'string' && body.refreshToken) {
    return { grant_type: 'refresh_token', refresh_token: body.refreshToken };
  }
  if (typeof body?.code === 'string' && typeof body.redirectUri === 'string') {
    return { grant_type: 'authorization_code', code: body.code, redirect_uri: body.redirectUri };
  }
  return null;
}

Deno.serve(async (req) => {
  const cors = handleOptions(req);
  if (cors) return cors;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const clientId = Deno.env.get('NOTION_OAUTH_CLIENT_ID');
  const clientSecret = Deno.env.get('NOTION_OAUTH_CLIENT_SECRET');
  if (!clientId || !clientSecret) {
    return json({ error: 'NOTION_OAUTH_CLIENT_ID/SECRET not set' }, 500);
  }

  const grant = grantOf((await req.json().catch(() => null)) as Body | null);
  if (!grant) return json({ error: 'code + redirectUri, or refreshToken, is required' }, 400);

  try {
    const res = await fetch(NOTION_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(grant),
    });
    if (!res.ok) {
      return json(
        { error: `Notion token request failed (${res.status})`, detail: await res.text() },
        502,
      );
    }
    const data = (await res.json()) as TokenResponse;
    if (!data.access_token) {
      return json({ error: 'Notion token response has no access_token' }, 502);
    }
    return json({
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? null,
      workspaceName: data.workspace_name ?? null,
    });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
