// Per-user Notion credential store (`public.notion_connections`) and the
// request-level token resolution used by every Notion-touching function.
//
// Resolution order:
//   1. valid session JWT + stored per-user connection → that user's token
//   2. otherwise → legacy NOTION_TOKEN secret (original single-user mode)

import { resolveUserId } from './auth.ts';
import { adminHeaders, readSupabaseAdminEnv, StoreError } from './supabase-admin.ts';

const TABLE = 'notion_connections';

export type NotionAuthType = 'oauth' | 'internal';

export type NotionConnectionRow = {
  user_id: string;
  access_token: string;
  auth_type: NotionAuthType;
  workspace_id: string | null;
  workspace_name: string | null;
  bot_id: string | null;
  connected_at: string;
};

export async function getNotionConnection(
  userId: string,
): Promise<NotionConnectionRow | null> {
  const { url } = readSupabaseAdminEnv();
  const res = await fetch(
    `${url}/rest/v1/${TABLE}?user_id=eq.${encodeURIComponent(userId)}&select=*`,
    { headers: adminHeaders() },
  );
  if (!res.ok) throw new StoreError(TABLE, 'select', res.status, await res.text());
  const rows = (await res.json()) as NotionConnectionRow[];
  return rows[0] ?? null;
}

export async function upsertNotionConnection(input: {
  userId: string;
  accessToken: string;
  authType: NotionAuthType;
  workspaceId?: string | null;
  workspaceName?: string | null;
  botId?: string | null;
}): Promise<void> {
  const { url } = readSupabaseAdminEnv();
  const res = await fetch(`${url}/rest/v1/${TABLE}`, {
    method: 'POST',
    headers: adminHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({
      user_id: input.userId,
      access_token: input.accessToken,
      auth_type: input.authType,
      workspace_id: input.workspaceId ?? null,
      workspace_name: input.workspaceName ?? null,
      bot_id: input.botId ?? null,
      connected_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) throw new StoreError(TABLE, 'upsert', res.status, await res.text());
}

export async function deleteNotionConnection(userId: string): Promise<void> {
  const { url } = readSupabaseAdminEnv();
  const res = await fetch(
    `${url}/rest/v1/${TABLE}?user_id=eq.${encodeURIComponent(userId)}`,
    { method: 'DELETE', headers: adminHeaders({ Prefer: 'return=minimal' }) },
  );
  if (!res.ok && res.status !== 404) {
    throw new StoreError(TABLE, 'delete', res.status, await res.text());
  }
}

export type ResolvedNotionAuth = {
  token: string;
  /** 'user' = per-user stored token, 'env' = legacy NOTION_TOKEN secret */
  source: 'user' | 'env';
  userId: string | null;
};

export async function resolveNotionAuth(req: Request): Promise<ResolvedNotionAuth | null> {
  const userId = await resolveUserId(req);
  if (userId) {
    const row = await getNotionConnection(userId);
    if (row) return { token: row.access_token, source: 'user', userId };
  }
  const envToken = Deno.env.get('NOTION_TOKEN');
  if (envToken) return { token: envToken, source: 'env', userId };
  return null;
}

/** Standard error body when neither a user connection nor the env token exists. */
export const NOTION_NOT_CONNECTED_ERROR =
  'Notion not connected: connect from the app settings (or set NOTION_TOKEN)';
