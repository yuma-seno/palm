# 仕組み（アーキテクチャ）

開発者向けに、Palm Poker がどう組み立てられているかを概念の粒度で説明します。メッセージや状態フィールドの細部は [`protocol.md`](protocol.md)、遊び方は [`play.md`](play.md)、デプロイは [`deploy.md`](deploy.md) を見てください。コードを触る前の手順は [`develop.md`](develop.md) です。

## 3 つの層と依存の向き

| 場所 | 責務 |
| --- | --- |
| `game/` | ポーカーのルール。純 TypeScript で、Worker・ソケット・ストレージのどれにも依存しません（使うランタイム機能は `crypto.getRandomValues` だけ）。画面が読む `ClientState` の形もここ（`game/engine.ts`）に 1 つだけ定義します |
| `worker/` | Cloudflare Worker 1 本。`worker/index.ts` が入口、`worker/auth/` がパスキー認証、`worker/room.ts` が部屋ごとの Durable Object `Room`、`worker/rooms.ts` が部屋の作成、`worker/stats.ts` が D1 の成績集計 |
| `src/` | React のクライアント（PWA）。画面は `src/screens/`、卓の部品は `src/table/`、共通 UI は `src/ui/`、文言は `src/i18n/` |

`migrations/` は D1 のスキーマ、`wrangler.jsonc` は Durable Object・D1・静的アセット・レート制限のバインディングです。

依存は一方向です。`game/` は誰も読まず、`worker/` と `src/` が `game/` の型と関数を読みます。`src/` は `worker/` のコードを読まず、通信はすべて HTTP と WebSocket 越しです（`src/game.ts` は `ClientState` を `TableState` として読みます）。

```mermaid
flowchart LR
  subgraph client["src/ （React クライアント）"]
    UI["画面・卓の部品"]
    ROOMTS["src/room.ts<br/>WebSocket クライアント"]
  end
  subgraph worker["worker/ （Cloudflare Worker）"]
    IDX["index.ts<br/>ルーティング・レート制限"]
    AUTH["auth/<br/>パスキー・トークン"]
    ROOMDO["room.ts<br/>Room Durable Object"]
  end
  GAME["game/<br/>純粋なルール"]
  D1[("D1<br/>users / passkey_credentials<br/>hand_players")]

  UI --> ROOMTS
  UI -- "HTTP /api/auth/*, /api/guest, /api/rooms" --> IDX
  ROOMTS -- "WebSocket /api/rooms/:code/ws" --> IDX
  IDX --> AUTH
  IDX -- "検証済みの本人" --> ROOMDO
  AUTH --> D1
  ROOMDO --> D1
  ROOMDO --> GAME
  UI -. "型と表示用の関数" .-> GAME
```

## 部屋・Durable Object・端末

1 つの部屋は Durable Object `Room` の 1 インスタンスで、部屋コードをその名前にします（`env.ROOM.getByName(code)`）。卓の状態の持ち主はこの `Room` だけで、各端末は同じ状態の見え方を受け取って描くだけです。ルールの判断（誰の番か、アクションが有効か）は `game/` の関数をこの `Room` が呼んで行い、端末は判断しません。

- 端末は `/api/rooms/<code>/ws` に WebSocket を張ります。ブラウザの WebSocket はヘッダを付けられないので、トークンはクエリ文字列で渡します。
- Worker は署名を検証し、通った要求にだけ本人の id を付けて `Room` に渡します。`Room` はその id だけを本人とみなすので、切断して戻った人は同じ席・同じ手札に戻ります。
- 状態は変わるたびに、各端末の持ち主に見せてよい範囲だけを切り出して送ります（自分の手札は自分にだけ届く）。端末は毎回まるごと受け取るので、取りこぼしを再生する仕組みはありません。再接続は 500ms から倍々で 8 秒が上限です（`src/room.ts` の `backoff`）。
- `Room` はアラームで自分を進めます。次のカードを配る、ショーダウンの結果を出す、といった時間で動く処理と、空になった部屋・古い部屋の片づけ（最後の接続が切れて 15 分、または何も起きないまま 6 時間）です。
- 部屋は 2 種類あります。ディーラーあり（作った人のボード画面が配る）と、ディーラーなし（着席している人が配る）です（`game/engine.ts` の `RoomMode`）。ハンドが終わるたび、各席の結果が D1 の `hand_players` に記録され、成績画面はこれを数えます。
- Worker の入口は `/api/` 全体に IP ごとの回数制限をかけます。

## 入室から 1 ハンドまで

```mermaid
sequenceDiagram
  participant P as 端末（プレイヤー）
  participant W as Worker
  participant R as Room (Durable Object)
  participant D as ディーラー端末

  Note over P,W: 参加の前にトークンを持つ
  P->>W: パスキー（/api/auth/*）またはゲスト（/api/guest）
  W-->>P: 署名つきトークン
  P->>W: WebSocket（/api/rooms/:code/ws?token=...）
  W->>W: トークンを検証
  W->>R: 本人の id を付けて転送
  P->>R: join（席を選ぶ）
  R-->>P: state（着席待ち）
  Note over R: 配れる人数がそろう
  D->>R: dealer（配る）
  R-->>P: state（ブラインド・手札）
  loop ベッティング
    R-->>P: state（自分の番）
    P->>R: action（フォールド・コール・レイズなど）
  end
  Note over R: アラームがストリートを進める
  R-->>P: state（ショーダウン）
  P->>R: showdown（オープン / マック）
  R->>R: 結果を確定し hand_players へ記録
  R-->>P: state（結果）
```

ディーラーなしの部屋では、最初のハンドを着席している人が配ります。最初のハンドは必ず人が配り、自動では始まりません。そのあとは、ショーダウンなしで終わったハンドは部屋が自分で次を配り、ショーダウンまで行ったハンドは勝った席が次を配ります。図のメッセージは概念を示すもので、実際の種類と順序は [`protocol.md`](protocol.md) が正です。

## 認証とゲスト

認証はパスキー（WebAuthn）だけで、パスワードもメールアドレスも持ちません。登録とログインは同じ操作で、どちらも `options`（認証器への依頼）と `verify`（その答えをトークンに交換）の 2 段です（`worker/auth/routes.ts`）。

- 資格情報は D1 の `users` と `passkey_credentials` に保存します（`migrations/0001_auth.sql`）。
- 確認が通ると HMAC で署名したトークンを返します。サーバーはセッションを保存しません（`worker/auth/token.ts`）。有効期間はセッションが 30 日、チャレンジが 5 分です。
- 署名鍵は Worker シークレット `AUTH_SECRET` です。ローカルでは `.dev.vars` に置きます（[`develop.md`](develop.md)）。
- 表示名の入力欄は画面になく、省略すると `Player 1A2B` のような名前が付きます。
- クライアントはトークンを localStorage の `palm.session` に置きます（`src/session.ts`）。

アカウントのない人は、QR か部屋のコードから**ゲスト**として着席できます。`POST /api/guest` が署名つきトークンを返し、これがその人のすべてです。`users` には何も書かず、部屋から見れば id が `guest:<uuid>` の 1 人にすぎません。トークンは `palm.guest` に置き、`palm.session` があればそちらを優先します。同じトークンで再接続するので、再読み込みしても同じ席に戻ります。部屋の作成（`POST /api/rooms`）はアカウントだけの操作で、ゲストのトークンでは 403 になります。

エンドポイントの本文と応答は [`protocol.md`](protocol.md) にあります。

## PWA とオフライン

`public/manifest.webmanifest` でホーム画面に追加できます。`public/sw.js`（本番ビルドでだけ登録、`src/main.tsx`）がキャッシュするのはアプリのシェルだけで、`/api/*` と WebSocket は素通しです。部屋の状態は Durable Object が持つので、キャッシュした状態は卓についての嘘になります。そのためオフラインのあいだは開くだけで、対局は繋がるまで動きません。

ホーム画面への追加は `src/install.ts` が受け持ちます。Chrome の `beforeinstallprompt` を読み込み時に捕まえ、トップ画面の下端のバーとして出します（インストール済みなら出しません）。iOS にはこのイベントがないので、バーから共有シートの手順を出します（`src/ui/Install.tsx`）。

## 画面の描き方

どの画面も 390 × 844 の固定サイズの枠に描き、端末のガラスに合わせて拡縮します（`src/ui/frame.ts`）。そのため、レイアウトは小さな電話でもタブレットでも同じ絵になります。ディーラーのボードだけは横長で描きます。翻訳された語が枠に収まるかは `src/ui/fit.test.ts` が全言語で測ります。

## 多言語（i18n）

対応言語は `src/i18n/languages.ts` の `LANGUAGES` で、`en`・`ja`・`zh-Hans`・`ko`・`es`・`pt-BR` の 6 つです。既定は `en` で、どれにも当たらないブラウザは英語になります。

- 辞書は `src/i18n/locales/<言語>.ts` にあり、ビルドに同梱します（読み込みの待ちはありません）。i18next と react-i18next を使い、画面は `useTranslation()` で語を引きます。型は `en` を基準にするので、辞書に無いキーは型エラーになります（`src/i18n/i18next.d.ts`）。
- 言語の決め方は `src/i18n/index.ts` の `initializeI18n` が行い、順番は (1) localStorage の `palm.language`（手動の選択）、(2) ブラウザの言語設定、(3) 既定の `en` です。
- ブラウザのタグは `narrowLanguage` で 6 言語に寄せます。`zh-*` は `zh-Hans`、`pt-*` は `pt-BR`、他の 4 言語は主タグだけで判断します（`en-GB`・`ja-JP`・`es-419` はそれぞれ en・ja・es）。
- 選んだ言語は `<html lang>` に反映します。
- 手動の選択を保存する `saveLanguage` は用意してありますが、現時点では画面から呼ぶ切替の UI はありません（テストだけが呼んでいます）。切替 UI を足すときは、`saveLanguage` で保存し、`i18next.changeLanguage` で切り替えてください。

ロケールの追加手順は [`develop.md`](develop.md#ロケールを追加する) です。
