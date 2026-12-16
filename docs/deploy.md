# Palm Poker: Cloudflare へのデプロイ運用

## 公開するのに用意するもの

用意するのは次の 3 つだけです。Cloudflare のアカウント（無料の Workers Free プランで足ります）と、GitHub リポジトリのシークレット 3 つを登録すれば、あとは main にマージされるたびに Cloudflare 側の構成ごと自動で更新されます。

| 用意するもの | 入れる場所 | 中身 |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | GitHub のリポジトリシークレット | 「Edit Cloudflare Workers」テンプレートに Account の `D1` `Edit` を足した API トークン |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub のリポジトリシークレット | Cloudflare のアカウント ID |
| `AUTH_SECRET` | GitHub のリポジトリシークレット | パスキー認証のトークンに署名する鍵（`openssl rand -hex 32` の出力） |

手順は [初回セットアップ](#初回セットアップ) にあります。

## 全体像

### 自動と手作業の境界

| 作業 | 誰が |
| --- | --- |
| Cloudflare のアカウントと API トークンの用意 | 人（初回のみ） |
| GitHub のシークレット 3 つの登録 | 人（初回のみ） |
| ビルド、D1 データベースの作成、マイグレーション、`workers.dev` のサブドメイン登録、Worker の公開、`AUTH_SECRET` の設定 | 自動（main へのマージごと） |
| 公開後のパスキー・操作感・PWA の実機確認 | 人（[デプロイ後の確認](#デプロイ後の確認)） |

### デプロイの流れ

main にマージされると `.github/atomaton/config.yaml` の `deploy.on_merge` にある `production` が走ります。きっかけはマージそのもので、`package.json` の `version` は関係ありません。

```mermaid
flowchart TD
  A[PR を main にマージ] --> B[Actions: atomaton-deploy / production]
  B --> C[npm run deploy]
  C --> D[npm run build<br/>dist/client と dist/palm_poker]
  D --> E[node scripts/provision.mjs]
  E --> E1[アカウントを決める]
  E1 --> E2[D1 palm-poker を探す / 無ければ作る]
  E2 --> E3[database_id をビルド済み wrangler.json に書く]
  E3 --> E4[migrations/ を --remote で適用]
  E4 --> E5[workers.dev のサブドメインを確かめ、無ければ登録]
  E5 --> F[wrangler deploy<br/>Worker・Durable Object・静的アセット]
  F --> G[wrangler secret put AUTH_SECRET]
```

- `npm run deploy` は `npm run build && node scripts/provision.mjs && wrangler deploy` です（`package.json`）。
- リポジトリの `wrangler.jsonc` は仮の `database_id`（`00000000-…`）のままです。provision はビルド成果物の `dist/palm_poker/wrangler.json` だけを書き換えるので、ローカル開発はアカウントなしで動きます。
- Worker のシークレットは `wrangler deploy` では設定されないため、`config.yaml` の 2 つ目のコマンドが `AUTH_SECRET` を毎回上書きします。`AUTH_SECRET` が空なら `AUTH_SECRET is empty: add the repository secret AUTH_SECRET` で止まります。

## 初回セットアップ

### 1. Cloudflare の API トークン

アカウントがなければ https://dash.cloudflare.com/sign-up で作ります。

1. https://dash.cloudflare.com/profile/api-tokens を開く
2. 「Create Token」→「Edit Cloudflare Workers」テンプレートを選ぶ
3. 「Add more」で、Account の `D1` に `Edit` を足す
4. Account Resources は自分のアカウントにする
5. 「Continue to summary」→「Create Token」。トークンはこの画面で一度しか出ないので、その場でコピーする

手順 3 が要ります。テンプレートが与える権限（[一覧](https://developers.cloudflare.com/fundamentals/api/reference/template/)）に D1 は入っていません。足し忘れると最初のデプロイが `d1 list` の認証エラーで止まります。

### 2. アカウント ID

ダッシュボードの右側に出ているか、`npx wrangler whoami` で分かります。

`CLOUDFLARE_ACCOUNT_ID` を設定すると、provision はアカウント発見を行わずこの ID を使います。deploy の job のコマンドすべてに同名の環境変数として渡るので、wrangler 自身のアカウント発見も省かれます。未設定でも動きますが、その場合は provision がトークンからアカウントを読みます。

- まず `GET /accounts`（`Account Settings Read` が要る）。断られたときだけ `wrangler whoami`（`User Memberships Read` が要る）に切り替わります。テンプレートの権限を削らなければどちらの経路でも通ります。
- トークンが 2 つ以上のアカウントを読める場合は、どれに配備するか決められないので一覧を挙げて止まります。Account Resources を 1 アカウントに絞って再発行してください。

設定しておくほうが確実です。

### 3. GitHub のシークレット

https://github.com/yuma-seno/palm/settings/secrets/actions で「New repository secret」から、上の表の 3 つを登録します。

`AUTH_SECRET` は署名鍵なので、デプロイのたびに作り直すとそのつど全員のトークンが無効になります。Worker のシークレットとして初回だけ生成し以後は読まない案もありましたが、値を持ち出せず入れ替えが難しいため、リポジトリのシークレットを正としています。デプロイは毎回この値で Worker のシークレットを上書きするので、両者はずれません。値は 32 文字以上が要ります（`worker/auth/token.ts`）。

### 4. 最初のデプロイ

最初のデプロイのための特別な操作はありません。何かを main にマージすれば `production` が自動で走ります。Actions の「atomaton-deploy」に run が出ます。

## 通常運用

PR を main にマージするだけです。Actions の「atomaton-deploy」で `production` の job が走り、ログに provision の各段が `provision:` 付きで出ます。どの段で落ちたかは、最後に出た `provision:` の行で分かります。

| 行 | 意味 |
| --- | --- |
| `provision: the account is ... (from CLOUDFLARE_ACCOUNT_ID)` | `CLOUDFLARE_ACCOUNT_ID` をそのまま使った（発見はしていない。アカウント名は出ない） |
| `provision: the API token belongs to the account ...` | 変数が無く、トークンからアカウントを読めた |
| `provision: the account has no D1 database palm-poker: creating it` | D1 が無かったので作る |
| `provision: the D1 database palm-poker is ..., in the account ...` | データベースが決まった |
| `provision: wrote the account and the database id into ...` | ビルド済みの設定を書き換えた |
| `provision: applied the migrations to palm-poker` | `migrations/` のマイグレーションが通った |
| `provision: the account ... has no workers.dev subdomain: registering ...` | サブドメインが無いので登録する（アカウント名の slug。アカウント名が分からないときは Worker 名 `palm-poker` の slug） |
| `provision: the workers.dev subdomain ... is taken by another account: registering ... instead` | 名前が他のアカウントに取られていたので、4 文字を足して登録し直す |
| `provision: the workers.dev subdomain is ...` | サブドメインが決まった |

そのあとに `wrangler deploy` の出力が続き、公開 URL `https://<サブドメイン>.workers.dev` が出ます。provision の段で落ちたときは、`provision:` で始まる行がエラーの本文です。

### マージを経ずに出したいとき

トークンを直したあとの再実行など、自動のデプロイが走らなかったときの代わりです。Actions の「atomaton-deploy」で「Run workflow」を押し、target に `production` を入れます。

```sh
gh workflow run atomaton-deploy.yml -f target=production
```

## 手元からデプロイする

CI と同じ 1 コマンドです。`wrangler login` は対話式なので CI では使えません（CI は `CLOUDFLARE_API_TOKEN` で認証します）。

```sh
npx wrangler login
npm run deploy
```

- 自分のアカウントに D1 が無ければ作られます。マイグレーションの適用前に確認を求められます（CI では確認は省かれます）。
- `wrangler login` は `CLOUDFLARE_API_TOKEN` を残さないので、サブドメインの自動登録は行われません（`provision: no CLOUDFLARE_API_TOKEN to call the account API with: leaving the workers.dev subdomain to wrangler` が出ます）。アカウントにサブドメインが無ければ `wrangler deploy` が確認を求めるので「はい」と答えます。トークンを環境変数に入れて走らせれば、CI と同じく provision が登録します。
- Worker のシークレットは `wrangler deploy` では設定されません。手元から出すときに一度だけ設定します。

```sh
export AUTH_SECRET=（GitHub のシークレットと同じ値）
printf '%s' "$AUTH_SECRET" | npx wrangler secret put AUTH_SECRET
```

## デプロイ後の確認

公開 URL を開いて、次を人が確認します。

- **パスキー** — スマホで公開 URL にアクセスし、Face ID などの実認証器で登録・ログインする（iOS Safari / Android Chrome のいずれか）。`workers.dev` ドメインでのパスキーは実機で確かめる項目です
- **操作感** — フォールド／コール（チェック）／レイズ、レイズシートの目盛りと −5/−1/+1/+5、手札を押さえて覗く動作を指で確認する
- **PWA** — トップ画面の下端に「ホーム画面に追加」のバーが出る。Android / デスクトップ Chrome は「追加」でネイティブのプロンプトが開く。iOS Safari は説明シートのとおり、共有ボタンから「ホーム画面に追加」へ進む。追加後は全画面（standalone）で開き、トップ画面にインストールの案内が残らないことを iOS / Android の両方で確認する

## トラブルシュート

デプロイのログは Actions の「atomaton-deploy」で読めます。

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| `d1 list` / `d1 create` が `Authentication error`（403）で止まる | トークンに `D1` の `Edit` が無い | [初回セットアップ](#1-cloudflare-の-api-トークン)の手順 3 をやり直す |
| `the API token is not associated with an account` | トークンからアカウントを読めない | `CLOUDFLARE_ACCOUNT_ID` を設定する。または `Account Settings Read` などを足す／アカウント単位のトークンにする |
| `the API token can read N accounts — ...` | トークンが複数アカウントを読める | Account Resources を 1 アカウントに絞って再発行する（または `CLOUDFLARE_ACCOUNT_ID` を設定する） |
| `AUTH_SECRET is empty: add the repository secret AUTH_SECRET` | リポジトリに `AUTH_SECRET` が無い | [GitHub のシークレット](#3-github-のシークレット)を登録し、手動で再実行する |
| デプロイは緑なのに認証 API が 500 | `AUTH_SECRET` が Worker に届いていない | 手元から `wrangler secret put AUTH_SECRET` を実行する（[手元からデプロイする](#手元からデプロイする)） |
| `provision: could not register a workers.dev subdomain for the account ...: PUT ...` | サブドメインを登録できなかった（デプロイは続く。続く `wrangler deploy` が同じ問題をもう一度言う）。本文の `errors[0].code` が `10000`（403）ならトークンの権限、`10031` か `409` なら名前が他のアカウントに取られている | 権限を直して再実行する。手で登録するなら、ダッシュボードの Workers & Pages → 設定、または手元で `npx wrangler deploy` を対話で一度走らせて「はい」と答える |
| `provision: could not read the workers.dev subdomain of the account ...: GET ...` | サブドメインを読めなかった（無いとは限らない。Cloudflare のエラーコード `10007` は「無い」なのでこの行にならない）。読めないまま登録すると名前が変わるので、provision は登録に進まない | 続く `wrangler deploy` は既存のサブドメインでそのまま公開できる。続かなければトークンの権限と Cloudflare の状態を確かめて再実行する |
| `expected one built Worker configuration under dist/ ...: run \`npm run build\` first` | provision だけを単独で走らせ、ビルドが無い | `npm run deploy` を使う（ビルドを含む） |
| `The assets property in your configuration is missing the required directory property.` | `npm run build` を飛ばして `wrangler deploy` だけを走らせた | `npm run deploy` を使う |
