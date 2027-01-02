-- Per-user connection stores for Notion and Google Calendar.
--
-- Until now the app was single-user: the Notion token lived in a Supabase
-- secret (NOTION_TOKEN) and the Google refresh token in the singleton
-- `google_oauth` row (id = 1). These tables key credentials by the
-- anonymous Supabase Auth user so any install can connect its own
-- accounts. The legacy secret / singleton row remain as fallbacks so the
-- original dev environment keeps working during the transition.
--
-- Like `google_oauth`, Edge Functions access these via service_role and
-- bypass RLS; anon/authenticated must never touch them directly.

create table if not exists public.notion_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  access_token text not null,
  -- 'oauth'    → token obtained via Notion public-integration OAuth
  -- 'internal' → internal integration token pasted by the user
  auth_type text not null default 'oauth'
    check (auth_type in ('oauth', 'internal')),
  workspace_id text,
  workspace_name text,
  bot_id text,
  connected_at timestamptz not null default now()
);

alter table public.notion_connections enable row level security;
revoke all on public.notion_connections from anon, authenticated;

create table if not exists public.google_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  scope text not null,
  connected_at timestamptz not null default now()
);

alter table public.google_connections enable row level security;
revoke all on public.google_connections from anon, authenticated;
