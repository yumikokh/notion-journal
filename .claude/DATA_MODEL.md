# データモデル

日記の置き場所は **Notion** か**この端末**のどちらか1つで、そこが source of truth。
読み書きは `JournalStore`（`src/features/storage/journal-store.ts`）を通す。

- Notion（`notion-store.ts`）: 端末から Notion API を直接呼ぶ。端末には接続情報・未送信の書き込み・キャッシュ・設定だけを置く
- 端末（`device-store.ts`）: 日記そのものを端末の SQLite に置く

**私たちのサーバーには誰の Notion トークンもジャーナルも保存しない**。

## データの所在

| データ | 置き場所 | 役割 |
|--------|---------|------|
| デイリー / ふりかえり / タスク（Notion に置く人） | **Notion** | source of truth |
| デイリー / ふりかえり / 習慣の一覧（端末に置く人） | 端末: **expo-sqlite** `nikki.db`、写真は `Documents/covers/` | source of truth。iPhone のバックアップに含まれる。アプリを消すと消える |
| 日記の置き場所 | 端末: **AsyncStorage** `nikki.journal_home` | `device` / `notion`。なければ `notion` |
| Notion のトークン | 端末: **expo-secure-store**（Keychain） | 本人の端末だけ。自動のまとめは画面のロック中に動くことが多いので、再起動後に一度ロックを外せば読める設定にする。`src/features/notion/token-store.ts` |
| Claude の APIキー（入れた人だけ） | 端末: **expo-secure-store**（Keychain） | 送る先は Anthropic だけ。画面にもログにも出さない。`src/features/ai/claude-key.ts` |
| 使う AI | 端末: **AsyncStorage** `nikki.ai_provider` | `device` / `claude`。なければ `device`。キーはアプリを消しても Keychain に残るので、別に持つ。入れ直したら、同意するまで送らない |
| 文章の書き方（文体・長さ・自分のルール） | 端末: **AsyncStorage** `nikki.writing_style` | 使う AI が守れない分は、送る前に外す（消しはしない）。`src/features/ai/writing-style.ts` |
| 未送信の書き込み | 端末: **AsyncStorage** `nikki.outbox` | 届いたことを確かめてから消す。`src/features/outbox/` |
| 週のまとめ | 端末: **AsyncStorage** `nikki.week_digest.<週の月曜>` | AI の答えと、その元にした文章、日記に残した文章。同じものを何度も AI に送らないためと、残したページが自分の書いたものかを見分けるため。`src/features/reflect/digest-store.ts` |
| 週のまとめを残し始めた日 | 端末: **AsyncStorage** `nikki.week_digest_since` | これより前に終わった週は、自動では残さない |
| 書きかけのふりかえり | 端末: **AsyncStorage** `nikki.reflection-draft.<週の月曜>` | 入力欄があったころの、保存していない下書き。読むだけで、もう書かない |
| 自動でまとめた記録（直近7日） | 端末: **AsyncStorage** `nikki.auto_summary_log` | 元にした本文と、書いた DIARY。本人が直したかどうかを見分けるため。`src/features/auto-summary/` |
| 自動のまとめが止まっている理由 | 端末: **AsyncStorage** `nikki.auto_summary_problem` | 本人が直す必要があるときだけ。まとめられたら消す |
| DB選択と列の対応づけ | 端末: **AsyncStorage** `notion-journal.notion_mapping` | `src/features/notion/mapping-config.ts` |
| 取得結果 | 端末: **TanStack Query 永続キャッシュ** | 再表示の高速化。消えてもよい |
| 検索用の本文の控え（Notion に置く人） | 端末: **expo-sqlite** `nikki-search.db`（`Library/Caches`） | 消えてもよい。バックアップに含まれない。接続を解除すると消す。`src/features/search/text-index.ts` |
| アプリ設定（リマインダー、配色、まとめ方の指示、自動でまとめる時刻） | 端末: **AsyncStorage** | ローカル専用 |
| Google の refresh token | **Supabase** `google_connections` | カレンダー連携を使う人だけ。配布前に端末側へ移したい（PHASES.md） |
| Supabase のセッショントークン | 端末: **expo-secure-store** | Google 連携を使う人だけ |

サーバー（Supabase Edge Functions）が Notion に関わるのは、OAuth の認可コードをトークンに
交換する1回と、その更新だけ。client secret をアプリに入れないためで、結果は保存せず端末に返す。

## 端末に置く日記（SQLite）

表は `days` / `posts` / `habit_checks` / `habits` / `reflections`。版は `PRAGMA user_version`。

- 投稿は1件1行。`id` は outbox の操作の id なので、再送しても二重にならない
- 写真はファイル名だけを記録する（アプリの更新でフォルダの場所が変わるため）
- カバー写真の候補（その日に撮った写真）は、開くたびに iPhone の写真ライブラリに聞く。一覧も写真もアプリには残さず、選んで切り取ったものだけを保存する
- 書き込み後はキャッシュを継ぎ足さず、読み直した内容で置き換える

Notion への移行（`move-to-notion.ts`）は、Notion に**ないものだけ**を足す。何度やっても結果は同じで、
全部写し終えてから置き場所を切り替える。端末の記録は残す。

## 検索

画面は `JournalStore` の3つの関数を使う（`src/features/search/use-journal-search.ts`）。言葉の照らし合わせは `find.ts`。

- `readTexts` — 端末にある文章。端末に置く人は日記の SQLite をそのまま読み、控えは作らない
- `refreshTexts` — Notion の変わった分を控えに足す。端末に置く人には何もしない
- `findTexts` — まだ控えにないページを、Notion の列の絞り込み（`contains`）で探す

Notion の控え（`text-index.ts`）は、ページの列（1日のまとめ・ふりかえりの欄）と本文を分けて持つ。列は一覧の
query で100ページずつ届くが、本文は1ページに1リクエストかかるため。

- 1回目は新しい順に、2回目からは `last_edited_time` で絞って、一覧を取る。途中で切れても続きから
- 本文は、変わったページ、次に新しい日の順に、1回で決まった数だけ（検索を開いたとき30、頼まれたとき100）。3件ずつ、Notion の上限（1分180回）に届かない速さで読む
- 検索を開くたびに確かめるのは5分に1回まで
- `readDay` / `readReflection` で開いたページは、その場で控えに入れる（リクエストは増えない）
- Notion の `contains` は全角やかなを区別する前提で、綴りを変えたもの（`spellings`）も並べて送る
- Notion の最終更新は分までしか分からないので、更新から2分以内に読んだページは次にもう一度読む
- 対応づけやデータベースを変えたら、その分は読み直す
- Notion から消えたページは変更の一覧に出てこないので、開いたときか、本文を読もうとしたときに控えからも消す

## 列の対応づけ（mapping）

列名はコードに書かない。どの列がどの項目かは `NotionMapping` が持つ。

- `daily`: `date`（必須）/ `feeling` / `diary` / `tasks`（relation）/ `habits`（checkbox の列名の配列）
- `reflection`（任意）: `date`（必須）/ `type` / `good` / `problem` / `tryNext` / `nextGoal`

**値が `null` の項目は、その機能ごと画面に出さない。** ふりかえり DB だけは例外で、選んでいなくても週のまとめは読める（Notion に残らないだけ）。
初回は列名と選択肢から推測する（`suggestMapping`）。確信が持てない列は `null` のままにし、推測で埋めない。

## 1日のページ

1日1ページ。日付の列で探し、なければ最初の書き込みで作る。

- **投稿**は本文の末尾に段落として**追記**する: `**10:32** (^^) いい天気`（時刻は太字、気分は任意）
- 気分・習慣・日記は列だけを更新する（変わった項目だけ送る）
- 本文の書き換えはしない。Notion で書いた文章に触らないので、保存ボタンも競合の確認も要らない

読むときは `parseBody`（`src/features/today/post.ts`）が投稿とそれ以外の文章に分ける。

## 書き込みの流れ（outbox）

1. 書いた瞬間に端末へ保存し、画面に出す（「未送信」）
2. 裏で1件ずつ、書いた順に送る
3. 届いたら読み取りキャッシュに反映してから、待ち行列から消す

| 失敗 | 扱い |
|---|---|
| 圏外・混雑・Notion の障害 | 間隔を延ばしながら再送。アプリに戻ったときにも送る |
| トークンが無効 | 止めて、再接続をお願いする |
| Notion に断られた（列が消えた等） | その1件だけ脇に置き、残りは送り続ける。本人が再送か破棄を選ぶ |

返事が届かなかった投稿は二重になり得るので、再送のときは本文に同じ投稿がないか先に確かめる。

## TanStack Query

- キーは `src/lib/query-keys.ts` に集約。永続化するのは `journal` / `reflection` で始まる成功した結果だけ
- 画面に出すのは「Notion から読んだもの」に「未送信の書き込み」を重ねたもの
  （`mergeDay` / `mergeMonth` / `mergePendingReflection`）
- 読めなかったものは、画面を移ったときと、送信が届いたときに自動で読み直す（`retryFailedQueries`）

## 週のふりかえり

画面に出すものは、読んだ日記からそのつど組み立てる（`src/features/reflect/`）。

1. `weekItems` — 投稿を、日付と気分つきの一覧にする。投稿の形をしていない日記は、その日の本文を1件とみなす
2. `buildWeekFacts` — 気分・習慣・写真・数。AI は関わらない
3. `digestWeek` — まとめの文と話題分け。Claude を選んだ人だけ。投稿に番号をつけて送り、話題ごとに番号を答えさせて、もとの投稿に結びつける。どの投稿とも結びつかない話題は捨てる。「かなしい」「いらいら」の投稿は `digestItems` で外してから送る

AI は `src/features/ai/generate.ts` を通す。写真とファイルのリンクは、そこで除いてから Anthropic へ送る。

週が終わると、`finishWeek` が文章にして（`digestPage`）、outbox から `WeeklyReflection`（`weekly-reflection.ts`）の
本文に書く。日付は週の日曜、`type` は Weekly。4つの欄には書かない。本文が空でなければ何もしない。
