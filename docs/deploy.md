# Palm Poker: Cloudflare へのデプロイ手順

人が設定するのは GitHub のシークレット 3 つだけです（Cloudflare の API トークンとアカウント ID、パスキーの署名鍵）。それが済むと、main にマージされるたびに、Cloudflare 側の構成ごと自動で更新されます。

## 何が自動で、何が人の手か

main へのマージで `npm run deploy` が走り、次の順に進みます。

1. `npm run build` — `dist/client` と `dist/palm_poker` を作る
2. `node scripts/provision.mjs` — `CLOUDFLARE_ACCOUNT_ID` をアカウントとして使う（設定されていなければトークンからアカウントを読む）。`palm-poker` の D1 データベースを探す（無ければ作る）。得た `database_id` をビルド済みの `dist/palm_poker/wrangler.json` に書き、`migrations/0001_auth.sql` を適用する。最後に `workers.dev` のサブドメインを確かめ、無ければ Cloudflare の API で登録する（アカウント名の slug。アカウント名が分からないときは Worker 名 `palm-poker` の slug。他のアカウントが同じ名前を持っていれば末尾に 4 文字を足した名前）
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

アカウント ID はこのトークンから provision が読めるので、必須ではありません。テンプレートにはアカウントを読むための `Account Settings Read` と `User Memberships Read` が入っています。provision はまず `GET /accounts` を呼び、これが断られたときだけ `wrangler whoami` に切り替わります。`GET /accounts` が要るのは `Account Settings Read` だけで、`wrangler whoami` のアカウント発見は `User Memberships Read` に依存します（この権限が無いと whoami は「Failed to automatically retrieve account IDs」で落ちます）。つまりテンプレートの権限を削らずに発行すればどちらの経路でも動き、`User Memberships Read` を外したトークンでも `GET /accounts` の側で通ります。トークンが 2 つ以上のアカウントを読める場合は、どちらに配備するかを provision は決められないので、一覧を名指しして止まります。そのときは Account Resources を 1 アカウントに絞って再発行してください。

手順 2 で `CLOUDFLARE_ACCOUNT_ID` を設定しておけば、provision はこのアカウント発見そのものを行わないので、上の 2 つの権限のどちらにも頼りません。

## 2. GitHub のシークレット 3 つ

https://github.com/yuma-seno/palm/settings/secrets/actions を開き、「New repository secret」で次の 3 つを登録します。

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 手順 1 のトークン |
| `CLOUDFLARE_ACCOUNT_ID` | アカウント ID。ダッシュボードの右側に出ているか、`npx wrangler whoami` で分かります |
| `AUTH_SECRET` | `openssl rand -hex 32` の出力（64 文字） |

`AUTH_SECRET` はパスキー認証のトークンに署名する鍵です。デプロイのたびに作り直すと、そのつど全員のトークンが無効になります。Worker のシークレットとして初回だけ生成し、以後は読まない案も検討しましたが、値を持ち出せず、入れ替えが「消して次のデプロイに任せる」になるため、リポジトリのシークレットを正としています。デプロイは毎回この値で Worker のシークレットを上書きするので、両者がずれることはありません。

`CLOUDFLARE_ACCOUNT_ID` は、deploy の job のコマンドすべてに同じ名前の環境変数として渡ります。provision はアカウント発見（`GET /accounts` も `wrangler whoami` も）を丸ごと飛ばしてこの ID を使うので、トークンがアカウントを読めなくても D1 の段に進めます。同じ変数が `wrangler deploy` と `wrangler secret put` にも渡るので、wrangler 自身のアカウント発見もそこで省かれます。未設定でも動きますが、その場合は provision がトークンからアカウントを読むので、`Account Settings Read` か `User Memberships Read` のどちらかがトークンに要ります（手順 1）。設定しておくほうが確実です。

## 3. 最初のデプロイ

**main にマージすると走ります。最初のデプロイのための操作はありません。** 何かを main にマージした時点で、`deploy.on_merge` の `production` が自動で実行されます。Actions の「atomaton-deploy」に run が出ているはずです。

1. ブランチを main にマージする（PR をマージするだけです）
2. Actions の「atomaton-deploy」で `production` の job が走る
3. ログに provision の各段が `provision:` 付きで出る

**きっかけはマージそのもので、バージョン番号ではありません。** バージョンを上げても上げなくても、main にマージされれば走ります。バージョンファイルは `package.json` の `version` で、何を出したかを記録するためのものです（`v` を打ったときだけ出す、といった制御はしていません）。

ログを上から読むと、`provision:` の行が次の順に出ます。どの段で落ちたかは、最後に出た `provision:` の行で分かります。

| 行 | 意味 |
| --- | --- |
| `provision: the account is ... (from CLOUDFLARE_ACCOUNT_ID)` | `CLOUDFLARE_ACCOUNT_ID` をそのままアカウントとして使った（アカウント発見はしていない）。ID だけなのでアカウント名は出ません |
| `provision: the API token belongs to the account ...` | 変数が無く、トークンからアカウントを読めた（`CLOUDFLARE_ACCOUNT_ID` を設定していればこの行は出ません） |
| `provision: the D1 database ... is ...` | `palm-poker` のデータベースが見つかった（この前に `has no D1 database ... creating it` が出れば作った） |
| `provision: wrote the account and the database id into ...` | ビルド済みの設定を書き換えた |
| `provision: applied the migrations to ...` | マイグレーションが通った |
| `provision: the workers.dev subdomain is ...` | サブドメインがこの名前で決まった。この前に `has no workers.dev subdomain: registering ...` が出ていれば、そのときに登録した |

そのあとに `wrangler deploy` の出力が続きます。`wrangler deploy` は公開 URL も出力します。`workers.dev` のサブドメインのぶんが `https://<サブドメイン>.workers.dev` です（4 で使います）。provision の段で落ちたときは、`provision:` で始まる行がエラーの本文です。

### 手で走らせたいとき

マージを経ずに出す必要があるとき（トークンを直したあとの再実行など）は、Actions の「atomaton-deploy」で「Run workflow」を押し、target に `production` を入れます。

```sh
gh workflow run atomaton-deploy.yml -f target=production
```

これは通常の経路ではなく、自動のデプロイが何らかの理由で走らなかったときの代わりです。マージすれば走るので、ふだんは使いません。

## 4. デプロイ後の確認（残る人の作業）

- **パスキー** — 公開 URL にスマホでアクセスし、Face ID などの実認証器で登録・ログインする。workers.dev ドメインでパスキーが使えるかは未検証の項目だった（iOS Safari / Android Chrome のいずれかで確認する）
- **操作感** — 押す操作（フォールド／コール（チェック）／レイズと、レイズシートの目盛り・−5/−1/+1/+5）と、手札を押さえて覗く動作を実際に指で確認する
- **PWA** — トップ画面を開くと下端に「ホーム画面に追加」のバーが出る。Android / デスクトップ Chrome はその「追加」がネイティブのプロンプトを開き、iOS Safari は説明シートの手順どおり、ツールバーの共有ボタンから「ホーム画面に追加」へ進む。追加したあとは全画面（standalone）で開き、トップ画面の下端にインストールの案内が何も残っていないことを iOS / Android の両方で確認する

## 手元からデプロイする

CI と同じ 1 コマンドです。`wrangler login` は対話式なので、CI では使えません（CI は `CLOUDFLARE_API_TOKEN` で認証します）。

```sh
npx wrangler login
npm run deploy
```

手元から出すと、自分のアカウントに D1 が無ければ作られます。適用前にマイグレーションの確認を求められ、CI ではこの確認は省かれます。

`wrangler login` は `CLOUDFLARE_API_TOKEN` を残さないので、手元からのデプロイではサブドメインの自動登録は行われません（`provision: no CLOUDFLARE_API_TOKEN ...` の行が出ます）。アカウントにまだサブドメインが無ければ、`wrangler deploy` がその場で確認を求めるので「はい」と答えてください。トークンを環境変数に入れてから走らせれば、CI と同じく provision が登録します。

Worker のシークレットは `wrangler deploy` では設定されないので、CI ではデプロイの後に `printf '%s' "$AUTH_SECRET" | npx wrangler secret put AUTH_SECRET` を走らせています（`config.yaml` の 2 つ目のコマンド）。手元から出すときに一度だけ設定するなら次を実行します。

```sh
export AUTH_SECRET=（GitHub のシークレットと同じ値）
printf '%s' "$AUTH_SECRET" | npx wrangler secret put AUTH_SECRET
```

## 困ったときに

- `workers.dev` のサブドメインでデプロイが止まる — アカウントにサブドメインがまだありません。provision が API で自動登録するので、通常はもう止まりません（「無い」は Cloudflare ではエラーコード `10007` で返り、provision はそれを「無い」として登録に進みます）。登録できなかったときは stderr に `provision: could not register a workers.dev subdomain for the account ...: PUT ...` が出て、デプロイはそのまま続きます（続きの `wrangler deploy` が同じ問題を自分の言葉でもう一度言います）。本文の `errors[0].code` が `10000`（ステータスは `403`）ならトークンの権限（手順 1）、`10031` か `409` なら名前が他のアカウントに取られています。手で登録するなら、ダッシュボードの Workers & Pages → 設定、または手元で `npx wrangler deploy` を一度対話で走らせて「はい」と答えてください（以後のデプロイは確認を求めません）
- `provision: could not read the workers.dev subdomain of the account ...: GET ...` が出る — サブドメインを読めていません（`10007` は「無い」なのでこの行にはなりません）。読めていない状態で登録すると、既にある名前とは別の名前を足して公開 URL が変わるため、provision は登録に進みません。段は `GET` です。ここで止まったときの `wrangler deploy` は、既にあるサブドメインを使ってそのまま公開できます（読めなかっただけで、無かったとは限りません）
- `d1 list` や `d1 create` が認証エラー（`Authentication error` / 403）で止まる — トークンに `D1` の `Edit` がありません。手順 1 の 3 をやり直します
- `the API token is not associated with an account` が出る — トークンからアカウントを読めていません。アカウントを読める権限（「Edit Cloudflare Workers」テンプレートの `Account Settings Read` など）を足すか、アカウント単位のトークンにします
- `AUTH_SECRET is empty` が出る — `config.yaml` は `AUTH_SECRET` を使うと宣言していますが、リポジトリにそのシークレットがありません。手順 2 をやり直します
- デプロイは緑なのに認証 API が 500 で止まる — `AUTH_SECRET` が Worker に届いていません。上の「手元からデプロイする」の最後のコマンドで設定します
- `The assets property in your configuration is missing the required directory property.` が出る — `npm run build` を飛ばして `wrangler deploy` だけを走らせています。`npm run deploy` はビルドを畳んであるので、この 1 コマンドで足ります
- デプロイのログは Actions の「atomaton-deploy」で読めます
