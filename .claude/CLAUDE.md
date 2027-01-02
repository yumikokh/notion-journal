# Nikki (notion-journal)

「何が起きて、どう感じたか」をその場で短く書き、週に一度ふりかえる iOS アプリ。書いたものは本人の Notion か、その iPhone の中に残る。
作者以外にも配る前提で作る。Web対応・課金はスコープ外。
タスク管理は姉妹アプリ Tanzaku の役割で、Nikki はその日に終えたタスクを読むだけ。

## Stack

- Expo (React Native) — iOS のみ
- TypeScript
- Expo Router（ファイルベースルーティング）
- TanStack Query（サーバー状態管理・永続キャッシュ）
- Supabase (Auth, Edge Functions / TypeScript・Deno)
- Notion API (OAuth 2.0)
- Google Calendar API (OAuth 2.0) + iCal フィード取得
- Apple Foundation Models（iPhone 内の AI。1日のまとめと週のふりかえりの下書き。どちらも任意）。自作の Expo モジュール `modules/on-device-ai` から呼ぶ
- Claude API（本人が自分の APIキーを入れて選んだときだけ、上の代わりに使う）。公式の TypeScript SDK は React Native に対応していないので `fetch` で呼ぶ（`src/features/ai/claude-client.ts`）
- expo-notifications（リマインダー）
- expo-media-library（その日に撮った写真を、カバーの候補に出す）
- Core Image（カバーの明るさとフィルター）。自作の Expo モジュール `modules/photo-look` から呼ぶ。切り取りと回転は expo-image-manipulator
- BGTaskScheduler（毎日の自動まとめ）。自作の Expo モジュール `modules/background-run` から呼ぶ。シミュレータでは動かないので実機で確かめる
- ウィジェット: WidgetKit (Swift) ※後フェーズ。`@bacons/apple-targets` 等で App Extension として追加

## Commands

```bash
npm install                       # 依存インストール
npx expo start                    # 開発サーバー起動（dev client / 実機にQR接続）
npx expo start --ios              # iOSシミュレータで起動（要Xcode）
npm test                          # テスト実行 (Jest + React Native Testing Library)
npx tsc --noEmit                  # 型チェック
npx expo lint                     # Lint
npm run mock:notion               # Notion の代役をローカルで起動（使い方は scripts/mock-notion.mjs の冒頭）
npx eas build --platform ios      # クラウドビルド (EAS Build)
npx eas submit --platform ios     # TestFlight 提出
```

## Architecture

- feature-first 構成。`src/features/{feature}/` 配下に screens, components, hooks, api, types を置く
- ルーティングは `app/` ディレクトリ（Expo Router）
- サーバー状態は TanStack Query で管理。**日記の置き場所は常に1つ（Notion か端末）で、そこが source of truth**。両者の同期はしない
- Notion へは端末から直接つなぐ（`src/features/notion/client.ts`）。サーバーは誰の Notion トークンも持たない
- 書き込みは必ず outbox（`src/features/outbox/`）を通す。先に端末へ保存し、送信は裏で再試行する。失敗しても入力は消さない
- 1日のページには追記だけする。本文の書き換えはしない
- Notion の列名をコードに書かない。対応づけ（`mapping-config.ts`）を通し、列がない機能は画面に出さない
- 日記の読み書きは `JournalStore`（`src/features/storage/`）を通す。画面と outbox は、置き場所が Notion か端末かを知らない
- 端末に置く日記は expo-sqlite（写真はファイル）。設定と未送信の書き込みは AsyncStorage、トークンは expo-secure-store

## Conventions

- ファイル名: コンポーネントは `PascalCase.tsx`、フック・ユーティリティは `camelCase.ts`、ルートファイルは Expo Router の規約（小文字）
- React は関数コンポーネント + Hooks
- 型は明示する。`any` 禁止
- テストは対象ファイルと同じ階層に `*.test.ts(x)` で配置
- コミットメッセージ: Conventional Commits (feat:, fix:, chore:, docs:, refactor:)
- 日本語UIだが、コード内の変数名・コメントは英語

## Key docs (read on demand)

仕様・設計の詳細は以下を参照。作業に関連するファイルだけ読むこと:

- `.claude/SPEC.md` — プロダクト仕様（ユーザーストーリー、画面構成）
- `.claude/DATA_MODEL.md` — データの所在とローカル保存スキーマ
- `.claude/PHASES.md` — 開発フェーズとMVP定義
- `.claude/nikki-spec-full.md` — 全体仕様の詳細リファレンス（背景、競合分析、AI設計など）

## Rules

- Notion のアクセストークンは本人の端末（expo-secure-store）だけに置く。サーバーに保存しない・ログに出さない
- OAuth の client secret はサーバー（Supabase secrets）だけに置く。クライアントに入れない
- AI はふつう端末内で動かす。外部の AI へ送るのは、本人が自分の APIキーを入れて同意したときだけ。送る中身を変えたら、同意の画面の文（`ai-choice-card.tsx`）も直す
- 本人の AI の APIキーは端末（expo-secure-store）だけに置く。私たちの APIキーは、アプリにもサーバーにも持たない
- Supabase のセッショントークンは expo-secure-store に保存
- 日本語UIだが、コード内の変数名・コメントは英語
- IMPORTANT: テスト追加なしで機能PRを出さない
