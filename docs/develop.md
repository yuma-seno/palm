# 開発の始め方

このリポジトリを手元で動かし、変更してテストするまでの手順です。全体の構造は [`architecture.md`](architecture.md)、デプロイは [`deploy.md`](deploy.md) にあります。

## 必要なもの

- Node.js 22.12 以上（npm が付いてきます）
- Cloudflare のアカウントは、手元で動かすだけなら要りません（Worker・Durable Object・D1 は開発サーバーの中でローカルに動きます）

## セットアップ

```sh
npm install
printf 'AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" > .dev.vars
npm run dev
```

`.dev.vars` はパスキーとゲストのトークンに署名する `AUTH_SECRET`（32 文字以上）を置くファイルです。`.dev.vars*` は `.gitignore` に入っているのでコミットされません。ないと、認証 API もルームへの接続も 500 で止まります。テストは `AUTH_SECRET` を自分で与えるので、`.dev.vars` は要りません。

`npm run dev` は Vite の開発サーバーを 1 本立ち上げるだけで、ページ・Worker・Durable Object・D1 がその中で動きます（[@cloudflare/vite-plugin](https://developers.cloudflare.com/workers/vite-plugin/)）。別に `wrangler dev` を走らせる必要はありません。

## npm scripts

`package.json` の `scripts` と同じです。

| コマンド | 何をするか |
| --- | --- |
| `npm run dev` | 開発サーバー（`vite`） |
| `npm run build` | `vite build`。成果物は `dist/client` と `dist/palm_poker` |
| `npm test` | `vitest run`。Worker ランタイム・D1・Durable Object をそのまま使います |
| `npm run typecheck` | `tsconfig.app.json`・`tsconfig.worker.json`・`tsconfig.game.json`・`tsconfig.node.json` の 4 つを `tsc --noEmit` で順に検査します |
| `npm run deploy` | ビルド → D1 の用意とマイグレーション（`scripts/provision.mjs`）→ `wrangler deploy`。手順と必要なシークレットは [`deploy.md`](deploy.md) |
| `npm run fonts` | `scripts/font-metrics.mjs` を実行し、画面が使う文字の幅表 `src/ui/fontMetrics.ts` を作り直します（下の「文言と幅」） |
| `npm run preview` | ビルド成果物のプレビュー（`vite preview`） |

## ディレクトリ構成

| 場所 | 中身 |
| --- | --- |
| `game/` | ポーカーのルール（純 TypeScript）。テストは同じ場所の `*.test.ts` |
| `worker/` | Worker の入口 `index.ts`、`auth/`（パスキー）、`room.ts`（Durable Object）、`rooms.ts`、`stats.ts`、`env.ts` |
| `src/` | React クライアント。`screens/`（画面）、`table/`（卓の部品）、`ui/`（共通 UI）、`i18n/`（文言）、`dev/`（開発用ギャラリー） |
| `test/` | Worker のテスト（ルームのソケット、パスキー、D1 など）、`scripts/provision.mjs` のテスト `provision.test.mjs`、テスト共通のヘルパー（`setup.ts`、`account.ts`、`table.ts` など） |
| `migrations/` | D1 のスキーマ（`0001_auth.sql` から連番） |
| `public/` | `manifest.webmanifest`、Service Worker `sw.js`、アイコン |
| `scripts/` | `provision.mjs`（デプロイ前の D1 の用意）、`font-metrics.mjs` |
| `wrangler.jsonc` | Durable Object・D1・静的アセット・レート制限のバインディング |
| `docs/` | このドキュメント一式（目次は [`README.md`](README.md)） |

各層の責務と依存の向きは [`architecture.md`](architecture.md) にあります。

新しいファイルの置き場所:

- ルールのテストは `game/`、ブラウザ側のテストは `src/` に、対象と同じ場所の `*.test.ts` として置きます。Worker と `scripts/` のテストは `test/` に置きます。
- 直下に置くのは、ツールが直下から読む設定ファイル（`package.json`、`tsconfig*.json`、`vite.config.ts`、`vitest.config.ts`、`wrangler.jsonc`、`index.html`）だけです。
- README と文書が使う画像は `docs/screenshots/` に置きます。
- ビルドや実行の出力（`dist/`、`.wrangler/`）と手元の秘密（`.dev.vars*`）はコミットしません（`.gitignore` 済み）。
- 一時的なメモやスクリプトはリポジトリに置きません。

## 開発用ギャラリー

`npm run dev` のあと、`/dev/?s=<key>` を開くと、固定のデータで 1 画面ずつ表示できます。画面を部屋につながずにレイアウトや文言を確かめるときに使います。`<key>` は `01`（ホーム）、`04a`（席を選ぶ）、`06`（自分の番）、`08`（レイズシート）、`09`（ショーダウン）、`dealer`（ディーラーのボード）のような画面番号です。全部の一覧と、それぞれの状態の説明は `src/dev/Gallery.tsx` の冒頭のコメントと画面の対応表にあります。

- 画面は実機と同じ 390 × 844 で描き、デザインのモックと同じセーフエリア（上 59px / 下 34px）を当てています。スクリーンショットの比較に使えます。
- `dealer` 系の画面は横長で、ウィンドウを横向きにすると出ます。
- 開発ビルドにだけ入り（`import.meta.env.DEV`、`src/main.tsx`）、`vite build` の成果物には入りません。

## テスト

```sh
npm test
```

1 つの vitest で 4 種類を走らせます（`vitest.config.ts`）。

| 場所 | 対象 |
| --- | --- |
| `game/**/*.test.ts` | ポーカーのルール |
| `test/**/*.test.ts` | Worker 本体（ルームのソケット、パスキー、D1 など） |
| `src/**/*.test.ts` | DOM を使わないブラウザ側の規則（URL、画面の状態、i18n、文言の幅など） |
| `test/**/*.test.mjs` | `scripts/provision.mjs` |

`game/` と `test/` は Cloudflare のテストプラグインの上で動くので、実際の Worker ランタイム・D1・Durable Object を使います。ファイルは並列に走らせず（`fileParallelism: false`）、全体で 1〜2 分かかります。1 ファイルだけ走らせるなら `npx vitest run game/engine.test.ts` のようにパスを渡します。

CI は `typecheck`・`test`・`build` と秘密情報のスキャンを別々のジョブで走らせます（`.github/atomaton/config.yaml` の `checks`）。手元でも提出前に `npm run typecheck`・`npm test`・`npm run build` を通してください。

### 文言と幅

画面の文言は 6 言語の辞書から引くので、英語で収まった語がポルトガル語では溢れる、ということが起こります。`src/ui/fit.test.ts` は、翻訳された語が動かないもの（アイコン、バッジ、枠の端、並んだ他のボタン）の隣に描かれる場所を一覧し、実際のフォントの幅で全言語を測ります。語を足す・変える・周りの箱を動かすときは、同じ変更でこの一覧の該当箇所も更新してください。収まらないときは語を短くするか、場所を広げます。これまでどの画面にも描かれていない文字を使うときは `npm run fonts` を実行し、`src/ui/fontMetrics.ts` の差分を変更に含めます。

## ロケールを追加する

対応言語は `src/i18n/languages.ts` の `LANGUAGES` です（現在は `en`・`ja`・`zh-Hans`・`ko`・`es`・`pt-BR`、既定は `en`）。言語を足す手順は次のとおりです。

1. `src/i18n/locales/<言語>.ts` を作ります。英語 `en.ts` と同じキーをすべて持つ辞書にします（型は `en` が基準で、足りないキーは型エラーになります）。
2. `src/i18n/locales/index.ts` の `resources` に、その辞書を足します。
3. `src/i18n/languages.ts` の `LANGUAGES` にコードを足し、`narrowLanguage` の `switch` に、ブラウザの言語タグ（主タグ）から新しい言語への対応を足します。
4. `npm run typecheck`・`npm test` を通します。`src/i18n/languages.test.ts` と `src/i18n/screens.test.ts` が全言語を見ます。
5. 新しい言語で画面が枠に収まるか、`src/ui/fit.test.ts` の結果を確かめます。使う文字が未知なら `npm run fonts` を実行します。

言語の決め方（保存した選択、ブラウザの設定、既定の順）は [`architecture.md`](architecture.md#多言語i18n) にあります。

## atomaton（開発基盤）

このリポジトリは、GitHub Actions で動くエージェント基盤 atomaton で開発しています。触らなくてもアプリの開発はできます。

- 設定は `.github/atomaton/config.yaml` の 1 ファイルです。ここで、環境の準備（`environment.setup_commands`：`npm ci` など）、PR の検査（`checks`：secrets・typecheck・test・build の 4 ジョブ）、main へのマージ時のデプロイ（`deploy.on_merge`）、マージ方針（`merge`）を宣言します。CI の流れは [`deploy.md`](deploy.md) を見てください。
- エージェントへの依頼は、Issue かコメントの先頭行に単独で `/atomaton` と書くのが合図です。続けて依頼の内容を書きます。
- エージェントの定義は `.github/atomaton/agent-definitions/`、手順書は `.github/atomaton/skills/`、本リポジトリ専用の設定の説明は `.github/atomaton/README.md` にあります。
- `.github/` の変更は人がマージします（`merge.governed_paths`）。
- 取り込める rulesets は `.github/atomaton/rulesets/main.json` です。シークレットやリポジトリ設定の手順は `.github/atomaton/README.md` と atomaton の導入ドキュメントに従ってください。
