// Resolves the calling user from the request's Supabase Auth JWT.
//
// All functions keep `verify_jwt = false` (the OAuth redirect bridges are
// hit by external browsers, and legacy single-user requests carry only
// the anon key), so user identity is resolved best-effort here instead:
// a valid session JWT → user id, anything else → null and the function
// falls back to the legacy env-based credentials.

export async function resolveUserId(req: Request): Promise<string | null> {
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  const jwt = auth.slice('Bearer '.length);

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !anonKey) return null;

  // The anon key itself is also sent as a Bearer token by unauthenticated
  // clients; /auth/v1/user rejects it (no `sub`), which maps to null here.
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${jwt}` },
  });
  if (!res.ok) return null;

  const user = (await res.json().catch(() => null)) as { id?: unknown } | null;
  return typeof user?.id === 'string' ? user.id : null;
}
