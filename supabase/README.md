# Supabase Edge Functions

このディレクトリは Notion + Claude へのアクセスを担うサーバー側コード。
すべての関数は TypeScript / Deno で書かれ、Supabase でホストされる。
**Notion トークンと Claude APIキーは Supabase secrets にだけ存在し、端末に出ない**。

## 関数

| 関数 | 入力 | 出力 | 役割 |
|---|---|---|---|
| `notion-today-get` | `{ date: "YYYY-MM-DD" }` | `{ page, bodyMarkdown }` | 2026/Daily DB から指定日のページ + 本文を取得 |
| `notion-today-save` | `{ notionPageId, date, properties, bodyMarkdown }` | `{ notionPageId }` | ページ作成 or 更新 + 本文置換 |
| `notion-month-get` | `{ yearMonth: "YYYY-MM" }` | `{ entries }` | カレンダー表示用の月次サマリー取得 |
| `notion-cover-upload` | `{ notionPageId, base64, mime, filename }` | `{ ok }` | ページカバー画像のアップロード |
| `ai-structure` | `{ bodyText, systemPrompt? }` | `{ diary }` | Claude で本文を日記ハイライトに要約 |
| `ai-weekly-analyze` | `{ weekStart, weekEnd }` (どちらも YYYY-MM-DD、weekEnd は含む) | `{ analysis, source }` | 指定週の Daily を集約して週次AI分析（summary / patterns / kpt / nextFocus）|
| `google-oauth-exchange` | `{ code, codeVerifier, redirectUri }` | `{ ok, scope }` | PKCE 認可コードを refresh_token に交換し `public.google_oauth` に保存 |
| `google-oauth-status` | なし | `{ connected, scope?, connectedAt? }` | 接続状態を返す |
| `google-oauth-disconnect` | なし | `{ ok }` | refresh_token を削除 + Google に revoke (best-effort) |
| `google-calendar-list` | `{ timeMin, timeMax, calendarId? }` (ISO 8601) | `{ events: { start, end, summary, description?, calendarId }[] }` | 指定範囲の予定を取得（refresh_token から access_token を都度更新） |
| `google-oauth-redirect` | (GET, ブラウザから) | HTML (302 相当) | Google が HTTPS のみ許可する OAuth redirect を受け、`notion-journal://google-oauth?...` にブリッジするだけ |
| `notion-oauth-exchange` | `{ code, redirectUri }` | `{ ok, workspaceName }` | Notion OAuth の認可コードを access_token に交換し `public.notion_connections` に保存（要サインイン） |
| `notion-oauth-status` | なし | `{ connected, authType?, workspaceName?, connectedAt? }` | Notion 接続状態を返す（レガシー `NOTION_TOKEN` は `authType: 'env'`） |
| `notion-oauth-disconnect` | なし | `{ ok }` | ユーザーの Notion 接続を削除 |
| `notion-oauth-redirect` | (GET, ブラウザから) | HTML (302 相当) | Notion の OAuth redirect を `notion-journal://notion-oauth?...` にブリッジするだけ |
| `notion-token-set` | `{ token }` | `{ ok, workspaceName }` | Internal Integration トークンを検証（`/v1/users/me`）して保存 |
| `notion-datasource-list` | なし | `{ dataSources: { id, title }[] }` | 接続トークンが見える data source を一覧（マッピング設定画面用） |
| `notion-datasource-get` | `{ dataSourceId }` | `{ id, title, properties: { name, type }[] }` | data source のスキーマを取得（プロパティ選択用） |

## 初回セットアップ

```bash
# 1. CLI 導入（未導入なら）
brew install supabase/tap/supabase

# 2. Supabase にログイン
supabase login

# 3. このディレクトリで `supabase init`（config.toml 生成）
supabase init

# 4. Web ダッシュボードで作ったプロジェクトに紐付け
supabase link --project-ref <your-project-ref>

# 5. シークレットを設定
supabase secrets set ANTHROPIC_API_KEY=sk-ant-xxx
supabase secrets set GOOGLE_OAUTH_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
supabase secrets set GOOGLE_OAUTH_CLIENT_SECRET=xxx
# Notion OAuth（Public Integration）用
supabase secrets set NOTION_OAUTH_CLIENT_ID=xxx
supabase secrets set NOTION_OAUTH_CLIENT_SECRET=xxx
# レガシー単一ユーザー用フォールバック（開発環境のみ・任意）
supabase secrets set NOTION_TOKEN=secret_xxx
supabase secrets set NOTION_DB_ID=9d854c37-a54c-835f-b449-876db44cf666

# 6. デプロイ
supabase functions deploy notion-today-get
supabase functions deploy notion-today-save
supabase functions deploy notion-month-get
supabase functions deploy notion-cover-upload
supabase functions deploy ai-structure
supabase functions deploy ai-weekly-analyze
supabase functions deploy google-oauth-exchange
supabase functions deploy google-oauth-status
supabase functions deploy google-oauth-disconnect
supabase functions deploy google-calendar-list
supabase functions deploy google-oauth-redirect
supabase functions deploy notion-oauth-exchange
supabase functions deploy notion-oauth-status
supabase functions deploy notion-oauth-disconnect
supabase functions deploy notion-oauth-redirect
supabase functions deploy notion-token-set
supabase functions deploy notion-datasource-list
supabase functions deploy notion-datasource-get

# DB migration (google_oauth / notion_connections / google_connections テーブル) を反映
supabase db push
```

## マルチユーザー化のセットアップ

per-user 接続（`notion_connections` / `google_connections`）を使うための追加設定:

1. **Notion integration 設定**: [Notion integrations](https://www.notion.so/my-integrations) で Public Integration にし、Redirect URI に
   `https://<project>.supabase.co/functions/v1/notion-oauth-redirect` を登録する。
   Client ID / Secret を `NOTION_OAUTH_CLIENT_ID` / `NOTION_OAUTH_CLIENT_SECRET` として secrets に設定。
2. **匿名サインインを有効化**: Supabase ダッシュボード → Authentication → Sign In / Up で
   **Anonymous Sign-ins** を ON にする。アプリは匿名ユーザーとしてサインインし、その
   user_id に接続情報が紐づく。
3. **migration の適用**: `supabase db push` で `notion_connections` / `google_connections` を作成。

レガシー動作: ユーザーの接続行が無い場合は `NOTION_TOKEN` secret（と `google_oauth` 単一行）に
フォールバックするので、既存の単一ユーザー開発環境はそのまま動く。

## ローカルでのテスト

```bash
# 全関数をローカル起動（Docker 必要）
supabase functions serve --env-file ./supabase/.env.local

# 別ターミナルで叩く
curl -i -X POST http://127.0.0.1:54321/functions/v1/notion-today-get \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"date":"2026-05-24"}'

# 週次AI分析（weekEnd は含む。日曜終わりの週なら 2026-05-18 〜 2026-05-24）
curl -i -X POST http://127.0.0.1:54321/functions/v1/ai-weekly-analyze \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"weekStart":"2026-05-18","weekEnd":"2026-05-24"}'
```

ローカル用の `supabase/.env.local`（gitignore 推奨）:
```
NOTION_TOKEN=secret_xxx
NOTION_DB_ID=9d854c37-a54c-835f-b449-876db44cf666
ANTHROPIC_API_KEY=sk-ant-xxx
```

## アプリ側の env

アプリは Supabase に接続するための **URL + anon key** が必要。
プロジェクトルートの `.env.local`（gitignore 済み）に:
```
EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
```
anon key は Supabase が「公開してよい」鍵として設計されているもの ── 端末バンドルに入っても問題ない。
