// Service-role access to the project's own PostgREST endpoint, used by
// Edge Functions to read/write connection tables that RLS hides from
// anon/authenticated. Extracted from google.ts so Notion connections can
// share the same plumbing.

export function readSupabaseAdminEnv(): { url: string; serviceRoleKey: string } {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRoleKey) {
    throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');
  }
  return { url, serviceRoleKey };
}

export function adminHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const { serviceRoleKey } = readSupabaseAdminEnv();
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export class StoreError extends Error {
  constructor(table: string, op: string, status: number, detail: string) {
    super(`${table} ${op} failed (${status}): ${detail}`);
  }
}
