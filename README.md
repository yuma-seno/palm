# Palm Poker

全員のスマホを机に置いて対面で遊ぶ、リアルタイムポーカーの PWA です。

ゲームのルールとルームの状態は入っています。画面・ジェスチャー・パスキー認証はまだ入っていません。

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
| `npm run typecheck` | `tsc --noEmit`（`src` / `worker` / `game` / 設定ファイル） |
| `npm run test` | `vitest run`（`game/` のルールのテスト） |
| `npm run build` | `vite build`（`dist/client` と `dist/palm_poker`） |
| `npm run deploy` | `npm run build` してから `wrangler deploy`（下の準備が要ります） |

### 置き場所

- `src/` — 画面（React）
- `game/` — ポーカーのルール。純 TS で、Worker にもソケットにも依存しません（`crypto.getRandomValues` だけを使うので Node でもブラウザでも動きます）
- `worker/` — Cloudflare Worker 1 本。`worker/index.ts` が入口、`worker/room.ts` がルームごとの Durable Object `Room`
- `wrangler.jsonc` — Durable Object・D1・静的アセットのバインディング

### ルームと WebSocket

`GET /api/rooms/:roomId/ws` に WebSocket でつなぐと、`roomId` に対応する `Room` に届きます。プロトコルは JSON です。

- 接続すると必ず 1 通 `{"type":"state","state":{...}}` が返ります。再接続の復帰はこの 1 通で完結します
- 席に着くには `{"type":"join","seat":0}`（seat は 0〜8）
- アクションは `{"type":"action","action":"check|call|bet|fold|allin","amount":n}`。レイズは `bet` で、`amount` はそのラウンドで自分が置く合計額（例: 20 がベット済みのところで 60 に上げるなら `amount: 60`）
- 不正なアクションには `{"type":"error","code":"..."}` が返り、状態は変わりません
- 状態が変わるたび、各クライアントへ自分用に絞ったスナップショットが届きます。他人の手札が届くことはありません。盤面（コミュニティカード）は実物の卓を見るので、既定では配りません

```js
// ブラウザのコンソールで
const ws = new WebSocket('ws://localhost:5173/api/rooms/demo/ws')
ws.onmessage = (e) => console.log(e.data)
// {"type":"state","state":{"roomId":"demo","phase":"waiting","seat":null,"holeCards":[],...}}
ws.onopen = () => ws.send(JSON.stringify({ type: 'join', seat: 0 }))
```

ブラインドは最初の接続のクエリで決まります（既定 10/20）。`ws://localhost:5173/api/rooms/demo/ws?sb=25&bb=50` のようにつなぐと、そのルームは 25/50 で続きます。2 人以上そろってから最後の変化が 5 秒続くと次のハンドが自動で始まり、誰も何もしないまま 6 時間たつとルームのストレージは消えます。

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
