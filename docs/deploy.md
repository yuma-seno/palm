# Palm Poker: Cloudflare へのデプロイ手順

人が設定するのは GitHub のシークレット 2 つだけです（Cloudflare の API トークンと、パスキーの署名鍵）。それが済むと、main にマージされるたびに、Cloudflare 側の構成ごと自動で更新されます。

## 何が自動で、何が人の手か

main へのマージで `npm run deploy` が走り、次の順に進みます。

1. `npm run build` — `dist/client` と `dist/palm_poker` を作る
2. `node scripts/provision.mjs` — トークンからアカウント ID を読み、`palm-poker` の D1 データベースを探す（無ければ作る）。得た `database_id` をビルド済みの `dist/palm_poker/wrangler.json` に書き、`migrations/0001_auth.sql` を適用する
3. `wrangler deploy` — Worker・Durable Object・静的アセットを公開する

リポジトリの `wrangler.jsonc` は仮の `database_id` のままです。provision はビルド成果物だけを書き換えるので、ローカル開発はアカウントなしで今までどおり動きます。

人がやるのは次の 2 つだけです。

## 1. Cloudflare のアカウントと API トークン

アカウントがまだなければ https://dash.cloudflare.com/sign-up で作ります（無料の Workers Free プランで足ります）。

1. https://dash.cloudflare.com/profile/api-tokens を開く
2. 「Create Token」→「Edit Cloudflare Workers」テンプレートを選ぶ
3. 同じ画面の「Add more」で、Account の `D1` に `Edit` を足す
4. Account Resources は自分のアカウントにする
5. 「Continue to summary」→「Create Token」。トークンはこの画面で一度しか出ないので、その場でコピーする

手順 3 が要ります。Cloudflare が公開しているテンプレートの権限一覧（https://developers.cloudflare.com/fundamentals/api/reference/template/）によると、「Edit Cloudflare Workers」が与えるのは Workers Routes・Workers Scripts・Workers KV Storage・Workers Tail・Workers R2 Storage・Account Settings・User Details・User Memberships で、D1 は入っていません。`D1` の `Edit` は D1 への書き込み権限です（https://developers.cloudflare.com/fundamentals/api/reference/permissions/）。足し忘れると、最初のデプロイが `d1 list` の認証エラーで止まります。

アカウント ID はこのトークンから `wrangler whoami` で読むので、調べて設定する必要はありません。テンプレートにはアカウントを読むための `Account Settings Read` と `User Memberships Read` が入っています。

## 2. GitHub のシークレット 2 つ

https://github.com/yuma-seno/palm/settings/secrets/actions を開き、「New repository secret」で次の 2 つを登録します。

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 手順 1 のトークン |
| `AUTH_SECRET` | `openssl rand -hex 32` の出力（64 文字） |

`AUTH_SECRET` はパスキー認証のトークンに署名する鍵です。デプロイのたびに作り直すと、そのつど全員のトークンが無効になります。Worker のシークレットとして初回だけ生成し、以後は読まない案も検討しましたが、値を持ち出せず、入れ替えが「消して次のデプロイに任せる」になるため、リポジトリのシークレットを正としています。デプロイは毎回この値で Worker のシークレットを上書きするので、両者がずれることはありません。

`CLOUDFLARE_ACCOUNT_ID` は要りません。以前の手順で登録した場合は消してかまいません。

## 3. 最初のデプロイ

`.github/atomaton/config.yaml` の `deploy.on_merge` に `production` のエントリが入っていれば、main に何かがマージされた時点で走ります。手で走らせるには、Actions の「atomaton-deploy」で「Run workflow」を押し、target に `production` を入れます。

```sh
gh workflow run atomaton-deploy.yml -f target=production
```

ログには provision の各段がそのまま出ます。データベースを作ったのか既にあったのか、見つけた ID は何か、どのファイルに書き込んだか、マイグレーションを適用したかが読めます。

## 4. デプロイ後の確認（残る人の作業）

- **パスキー** — 公開 URL にスマホでアクセスし、Face ID などの実認証器で登録・ログインする。workers.dev ドメインでパスキーが使えるかは未検証の項目だった（iOS Safari / Android Chrome のいずれかで確認する）
- **操作感** — 4 つのジェスチャー（押して覗く、ノック＝チェック、チップドラッグ＝ベット、スワイプ＝フォールド）を実際に指で動かして確認する
- **PWA** — ホーム画面への追加と全画面表示を iOS / Android の両方で確認する

## 手元からデプロイする

CI と同じ 1 コマンドです。`wrangler login` は対話式なので、CI では使えません（CI は `CLOUDFLARE_API_TOKEN` で認証します）。

```sh
npx wrangler login
npm run deploy
```

手元から出すと、自分のアカウントに D1 が無ければ作られます。適用前にマイグレーションの確認を求められ、CI ではこの確認は省かれます。

Worker のシークレットは `wrangler deploy` では設定されないので、CI ではデプロイの後に `printf '%s' "$AUTH_SECRET" | npx wrangler secret put AUTH_SECRET` を走らせています（`config.yaml` の 2 つ目のコマンド）。手元から出すときに一度だけ設定するなら次を実行します。

```sh
export AUTH_SECRET=（GitHub のシークレットと同じ値）
printf '%s' "$AUTH_SECRET" | npx wrangler secret put AUTH_SECRET
```

## 困ったときに

- `wrangler deploy` が `workers.dev` のサブドメイン登録の確認で止まる — アカウントに workers.dev のサブドメインがまだありません。ダッシュボードで登録するか、手元で `npx wrangler deploy` を一度対話で走らせて「はい」と答えてください（以後のデプロイは確認を求めません）
- `d1 list` や `d1 create` が認証エラー（`Authentication error` / 403）で止まる — トークンに `D1` の `Edit` がありません。手順 1 の 3 をやり直します
- `the API token is not associated with an account` が出る — トークンからアカウントを読めていません。アカウントを読める権限（「Edit Cloudflare Workers」テンプレートの `Account Settings Read` など）を足すか、アカウント単位のトークンにします
- `AUTH_SECRET is empty` が出る — `config.yaml` は `AUTH_SECRET` を使うと宣言していますが、リポジトリにそのシークレットがありません。手順 2 をやり直します
- デプロイは緑なのに認証 API が 500 で止まる — `AUTH_SECRET` が Worker に届いていません。上の「手元からデプロイする」の最後のコマンドで設定します
- `The assets property in your configuration is missing the required directory property.` が出る — `npm run build` を飛ばして `wrangler deploy` だけを走らせています。`npm run deploy` はビルドを畳んであるので、この 1 コマンドで足ります
- デプロイのログは Actions の「atomaton-deploy」で読めます
