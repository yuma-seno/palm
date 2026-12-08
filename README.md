# Palm Poker

全員のスマホを机に置いて対面で遊ぶ、リアルタイムポーカーの PWA です。

パスキー認証と、対局の画面（デザイン 01〜10）・4 つのジェスチャー・ルームの WebSocket クライアント・PWA のシェルまでが入っています。ルームの進行（ベットの裁定・ショーダウン）と、ルームを作る／始める API はまだ実装されていません。

## 開発

必要なもの: Node.js 22.12 以上（npm が付いてきます）

```sh
npm install
npm run dev        # http://localhost:5173/
```

`npm run dev` は Vite の開発サーバーを 1 本立ち上げるだけで、ページ・Worker・Durable Object・D1 がその中で動きます（[@cloudflare/vite-plugin](https://developers.cloudflare.com/workers/vite-plugin/) がまとめてくれます）。別に `wrangler dev` を走らせる必要はありません。

| コマンド | 何をするか |
| --- | --- |
| `npm run dev` | 開発サーバー |
| `npm test` | vitest（Worker ランタイム・D1・Durable Object をそのまま使う）。`AUTH_SECRET` はテストが自分で与えるので `.dev.vars` は要りません |
| `npm run typecheck` | `tsc --noEmit`（`src` / `worker` / `vite.config.ts` の 3 つ。テストも `worker` 側で見ます） |
| `npm run build` | `vite build`（`dist/client` と `dist/palm_poker`） |
| `npm run deploy` | `npm run build` してから `wrangler deploy`（下の準備が要ります） |

### 置き場所

- `src/` — 画面（React）
- `worker/` — Cloudflare Worker 1 本。`worker/index.ts` が入口、`worker/room.ts` がルームごとの Durable Object `Room`
- `wrangler.jsonc` — Durable Object・D1・静的アセットのバインディング

### 画面

| 画面 | 場所 | 何が出るか |
| --- | --- | --- |
| 01 ホーム | `src/screens/Home.tsx` | パスキーで続ける |
| 02 ルーム作成 | `src/screens/RoomCreate.tsx` | QR と 4 文字のコード、開始ボタン |
| 03 参加 | `src/screens/JoinScan.tsx` | カメラで QR を読む／コードを手入力 |
| 04 着席待ち | `src/screens/SeatWait.tsx` | 席に着くまでの待ち |
| 05〜08 対局 | `src/screens/Table.tsx` | 状態・ベット・コミット・手札・スタックを 1 枚で兼ねる |
| 09 ショーダウン | `src/screens/Showdown.tsx` | 役・収支・次の手 |
| 10 初回ヒント | `src/table/FirstHint.tsx` | 初めての対局に重ねる 3 コマ |

### ジェスチャー

| 操作 | 何が起きるか |
| --- | --- |
| 手札を押さえる | めくる。離すと戻る（押下 240ms / 解放 180ms） |
| 手札を上へ払う | フォールド。220ms |
| スタックを上へ運ぶ | ベット。運んだ高さが額になり、上まで運ぶとオールイン（長押しでもオールイン） |
| コールのチップを上へ運ぶ | コール |
| 卓を 2 回叩く | チェック。2 打目が 320ms 以内のときだけ効きます |

確定ラインを越えて指を離すと送信、越える前に離すとスタックへ戻ります（コミット後に跳ね返す動きはありません）。

触覚（`navigator.vibrate`）は補助で、iOS では鳴りません。光・音・ラインの発光が確認の本体です（`src/haptics.ts` / `src/sound.ts`）。

### 認証

認証はパスキーだけで、パスワードもメールアドレスも持ちません。資格情報は D1 の `users` と `passkey_credentials` に保存します（`migrations/0001_auth.sql`）。確認が通ったあとは HMAC で署名したトークンを返し、サーバー側にセッションは保存しません。

署名鍵は Worker シークレット `AUTH_SECRET` です。ローカルではリポジトリ直下の `.dev.vars` に置きます（`.dev.vars*` はコミットされません）。32 文字以上が要ります。

```sh
printf 'AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" > .dev.vars
```

`AUTH_SECRET` がないと、認証 API もルームへの接続も 500 で止まります。

登録とログインは同じ操作です。どちらも `options` で認証器への依頼を作り、`verify` でその答えをトークンと交換します。

| エンドポイント | 本文 | 応答 |
| --- | --- | --- |
| `POST /api/auth/register/options` | `{ displayName? }`（省略できます） | `{ options, challengeToken }` |
| `POST /api/auth/register/verify` | `{ response, challengeToken }` | `{ token, user: { id, displayName } }` |
| `POST /api/auth/login/options` | なし | `{ options, challengeToken }` |
| `POST /api/auth/login/verify` | `{ response, challengeToken }` | `{ token, user: { id, displayName } }` |

`options` はそのまま `@simplewebauthn/browser` の `startRegistration` / `startAuthentication` に渡せます。`challengeToken` はチャレンジと有効期限を署名して持たせたもので、`verify` にそのまま返してください。

ホーム画面には名前の入力欄がないので、`displayName` は省略できます。省略すると `Player 1A2B` のような名前になります。

トークンの寿命は 1 時間、チャレンジは 5 分です。期限が切れたら、同じパスキーの操作でもう一度発行してください。

### ルームへの接続

`GET /api/rooms/:roomId/ws` に WebSocket でつなぐと、`roomId` に対応する `Room` に届き、接続した直後に state が 1 通返ります。トークンがない接続は 401 になります。トークンはクエリの `token` か、`Authorization: Bearer <token>` で渡します。

```js
// ブラウザのコンソールで（token は /api/auth/*/verify が返したもの）
const ws = new WebSocket(`ws://localhost:5173/api/rooms/demo/ws?token=${token}`)
ws.onmessage = (e) => console.log(e.data)
// {"type":"state","state":{"room":"demo"}}
```

Worker は検証に通ったリクエストへ `X-User-Id` ヘッダを付けてから `Room` に渡します。クライアントが同じ名前で送ってきたヘッダは捨てます。

### ルームのメッセージ

`src/room.ts` がその socket を張ります。こちらから送るのは 2 つだけです。

```jsonc
{"type":"join","seat":3}
{"type":"action","action":"bet","amount":400}   // action は check / fold / bet / call / allin
```

サーバーからは `{"type":"state","state":{…}}`（接続直後と、変わるたび）と `{"type":"error","code":"…"}` が来ます。state は「自分に見える分だけ」のスナップショットなので、切断しても繋ぎ直して `join` を送り直せば足ります（取りこぼしの再生はしません）。再接続は 500ms から倍々で、8 秒で頭打ちです。

`TableState` の形は `src/game.ts` にあります。`bigBlind` と `canStart` も state で来る想定です。

### 開発用ギャラリー

`npm run dev` のあと `/dev/?s=05` を開くと、固定のデータで 1 画面ずつ出せます。使えるのは `01`〜`06`・`06n`・`09`・`10` で、`05`・`06`・`10` は同じ対局画面（`06` は自分の番、`10` はヒントを重ねたところ、`06n` はコール額 0 でノックが効く状態）です。`07`（手札をめくったところ）と `08`（チップを運んでいるところ）は押して初めて出るので、ギャラリーではなくジェスチャーを動かして撮ります。開発ビルドにだけ入り、`vite build` の成果物には入りません。デザインのモックと同じセーフエリア（上 59px / 下 34px）を当ててあるので、スクリーンショットの比較に使えます。

### オフライン

`public/sw.js` はアプリのシェルだけをキャッシュします。`/api/*` と WebSocket は素通しで、オフラインのあいだは繋がりません（対局はサーバーが持つ状態なので、繋ぎ直すまで動きません）。`public/manifest.webmanifest` でホーム画面に追加できます。

## デプロイ

まだデプロイは設定していません（`config.yaml` の `deploy` は空です）。有効にするときは、次の準備が先に要ります。

1. Cloudflare アカウントで D1 データベースを作り、`wrangler.jsonc` の `d1_databases[0].database_id` を、`npx wrangler d1 create palm-poker` が表示する id に差し替える（今は `00000000-...` の仮の値です。ローカル開発はこのままで動きます）
2. リポジトリのシークレット（Settings → Secrets and variables → Actions）に次を設定する
   - `CLOUDFLARE_API_TOKEN` — Workers と D1 を触れるトークン
   - `CLOUDFLARE_ACCOUNT_ID` — 対象のアカウント id
3. `.github/atomaton/config.yaml` の `deploy.on_merge` に `npm run deploy` を足す

手元から出すなら `npx wrangler login` のあと `npm run deploy` です。`wrangler login` は対話式なので CI からは使えません。CI は上の 2 つのシークレットで認証します。

`wrangler deploy` は `vite build` が書き出す `dist/palm_poker/wrangler.json` を読んでデプロイします。このファイルが `assets` の `directory` を持つので、ビルドを飛ばすと `The assets property in your configuration is missing the required directory property.` で落ちます。`npm run deploy` はビルドを畳んであるので、CI でも手元でもこの 1 コマンドで足ります（`dist` はコミットしていないので、デプロイの job は必ずビルドから始まります）。

---

以下は、このリポジトリの開発基盤である atomaton の説明です。触らなくても開発はできます。

## atomaton（開発基盤）

atomaton（GitHub Actions で動くエージェント配布物）を導入済みのテンプレートリポジトリです。「Use this template」からリポジトリを作ると、atomaton が入った状態で始められます。

- 導入バージョン: v0.36.3

### 作った後にやること

1. **シークレットを設定する**（Settings → Secrets and variables → Actions）
   - `ORCAROUTER_API_KEY` — エージェントの実行に必須
   - `ATOMATON_UPDATE_TOKEN` — 新リリースを自動で取り込む場合に必要（Contents / Pull requests の読み書き＋Workflows の書き込み権限を持つ PAT）
2. **リポジトリ設定を合わせる**（テンプレートからは引き継がれません）
   - Pull Requests: マージ方法は Merge commit のみ、Automatically delete head branches を有効化
   - Actions → Workflow permissions: Read and write permissions ＋ Allow GitHub Actions to create and approve pull requests を有効化
   - Actions → Actions policies: Enforcement を Active にして新しいポリシーを作る
     - GitHub は 2026-12-02 から、public リポジトリで `pull_request_target` を既定でブロックします。設定しないと PR の入口ワークフローが起動しません
     - 許可するイベント: `pull_request_target` のみ
     - 対象ワークフロー: `.github/workflows/atomaton-pr-entry.yml` と `.github/workflows/atomaton-pr-closed.yml` の 2 ファイル。**全ワークフローへの許可にはしない**
   - Rules → Rulesets → New ruleset → Import a ruleset で、同梱の `.github/atomaton/rulesets/main.json` を取り込む
3. **エージェントに初期設定を頼む**
   - 新しい Issue を作り、本文の先頭行に単独で `/atomaton` と書き、続けて「このプロジェクトに合わせて `environment.setup_commands` を設定して」など、やってほしいことを書く。エージェントが config を整えます

### LLM プロバイダーについて

プロバイダーは OrcaRouter に限定されません。エージェント定義（`.github/atomaton/agent-definitions/`）の `provider` を変更し、そのプロバイダー用の名前でシークレットを設定すれば、対応している他のプロバイダーも利用できます。

### 使い方

- エージェントへの依頼は Issue / コメントの先頭行に単独で `/atomaton` と書くのが合図です
- atomaton の新リリースは毎日自動で検知され、通知 Issue が立ちます（シークレット未設定でも検知は動きます）
