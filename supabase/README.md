# Supabase Edge Functions

アプリに入れられない鍵（OAuth の client secret）が要る処理だけを置く。
AI は iPhone の中で動くので、ここには関わらない（`modules/on-device-ai`）。
**Notion の読み書きはアプリが直接行い、ここには誰の Notion トークンもジャーナルも保存しない。**

Supabase を設定しなくても、Notion のトークンを貼り付ければアプリは使える（Notion ログイン・Google カレンダーが出ないだけ）。

## 関数

| 関数 | 入力 | 出力 | 役割 |
|---|---|---|---|
| `notion-oauth-exchange` | `{ code, redirectUri }` または `{ refreshToken }` | `{ accessToken, refreshToken, workspaceName }` | Notion ログインの最後の1回だけ client secret を使う。結果は保存せず返す |
| `notion-oauth-redirect` | (GET, ブラウザから) | HTML | Notion からの戻り先を `notion-journal://notion-oauth?...` に渡す |
| `google-oauth-exchange` | `{ code, codeVerifier, redirectUri }` | `{ ok, scope }` | refresh token を `google_connections` に保存（要サインイン） |
| `google-oauth-status` / `google-oauth-disconnect` | なし | 接続状態 / `{ ok }` | 本人の接続だけを扱う（要サインイン） |
| `google-calendar-list` | `{ timeMin, timeMax, calendarId? }` | `{ events }` | 期間の予定（要サインイン） |
| `google-oauth-redirect` | (GET, ブラウザから) | HTML | Google からの戻り先を `notion-journal://google-oauth?...` に渡す |

「要サインイン」の関数は匿名サインインのユーザーごとにデータを分ける。

## セットアップ

```bash
supabase login
supabase link --project-ref <your-project-ref>

supabase secrets set GOOGLE_OAUTH_CLIENT_ID=xxx.apps.googleusercontent.com GOOGLE_OAUTH_CLIENT_SECRET=xxx
supabase secrets set NOTION_OAUTH_CLIENT_ID=xxx NOTION_OAUTH_CLIENT_SECRET=xxx

supabase db push
supabase functions deploy
```

- **匿名サインイン**（Google カレンダーに必要）: ダッシュボード → Authentication → Sign In / Up → Anonymous Sign-ins を ON
- **Notion ログイン**: [Notion integrations](https://www.notion.so/my-integrations) で public integration を作り、Redirect URI に
  `https://<project>.supabase.co/functions/v1/notion-oauth-redirect` を登録。Client ID はアプリ側の
  `EXPO_PUBLIC_NOTION_OAUTH_CLIENT_ID` にも入れる

## 旧構成からの移行（配る前に必須）

以前の `notion-*` と `ai-*` の関数は、今のアプリでは使わない。
コードを消しても**デプロイ済みの関数と secret は残る**ので、手で消す。

```bash
supabase functions delete notion-today-get
supabase functions delete notion-today-save
supabase functions delete notion-today-append
supabase functions delete notion-month-get
supabase functions delete notion-journal-range
supabase functions delete notion-cover-upload
supabase functions delete notion-cover-remove
supabase functions delete notion-weekly-get
supabase functions delete notion-weekly-list
supabase functions delete notion-weekly-save
supabase functions delete notion-debug
supabase functions delete notion-datasource-list
supabase functions delete notion-datasource-get
supabase functions delete notion-token-set
supabase functions delete notion-oauth-status
supabase functions delete notion-oauth-disconnect
supabase functions delete ai-structure
supabase functions delete ai-weekly-analyze
supabase functions delete ai-weekly-draft
supabase secrets unset NOTION_TOKEN NOTION_DB_ID ANTHROPIC_API_KEY
```

まだデプロイしていないものは「見つからない」と出るだけなので、そのまま進めてよい（`supabase functions list` で確認できる）。
そのあと `supabase db push` と `supabase functions deploy`。Google カレンダーは一度つなぎ直しになる。
