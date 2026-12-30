-- Notion credentials live only on the user's own device now (see
-- src/features/notion/token-store.ts). Nothing reads this table any more,
-- so don't keep anyone's token in it.

drop table if exists public.notion_connections;
