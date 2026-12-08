# Palm Poker: Cloudflare へのデプロイ手順

このドキュメントは、コードを Cloudflare に初めて公開するまでの手順を、コマンドの実体つきで書いたものです。実装はすべて済んでおり、残っているのはここに書いた設定だけです。設定が済むと、main にマージされるたびに自動でデプロイされます。

## 0. 前提

- Cloudflare のアカウントがまだなければ https://dash.cloudflare.com/sign-up で作る。無料の Workers Free プランで足りる（この構成は無料枠に収まるよう設計した。根拠は Issue #4 の設計スレッド）
- D1 の作成には wrangler が動く環境（プロジェクトのクローン、Node.js 22.12 以上）を使う
- 作業場所は 2 つ: ターミナル（手順 1・4・5）と、ブラウザ（手順 2・3）

## 1. D1 データベースを作る

プロジェクトのルートで:

```sh
npx wrangler login        # ブラウザが開くので Cloudflare にログイン
npx wrangler d1 create palm-poker
```

成功すると出力の最後にこのようなブロックが出る:

```
[[d1_databases]]
binding = "DB"
database_name = "palm-poker"
database_id = "3f2b1c9a-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

この `database_id` を `wrangler.jsonc` の該当箇所に書き込む。現状は仮の値が入っている:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "palm-poker",
    // この行（00000000-...）を作った id に差し替える
    "database_id": "00000000-0000-0000-0000-000000000000"
  }
]
```

この 1 行の変更を main にコミット・プッシュする（Issue #4 に「設定した」と書けばエージェントが積むこともできる）。

なお、ローカル開発はこの仮の値のままで動く。差し替えは最��のデプロイの前に必要になるだけである。

## 2. API トークンを作る

ブラウザで https://dash.cloudflare.com/profile/api-tokens を開く。

1. 「Create Token」→「Edit Cloudflare Workers」のテンプレートを選ぶ
2. スコープはデフォルトのままでよい（Workers Scripts 編集、Account Settings 読み取り、D1 編集を含む）
3. Account Resources は自分のアカウントに限定する
4. 「Continue to summary」→「Create Token」

トークンはこの画面で一度しか表示されないので、その場でコピーする。

## 3. アカウント ID を調べる

https://dash.cloudflare.com を開いたときの右側「Account ID」。またはターミナルで `npx wrangler whoami` の出力にも出る。32 桁の英数字。

## 4. GitHub のシークレットに 3 つ入れる

https://github.com/yuma-seno/palm/settings/secrets/actions を開き、「New repository secret」で次の 3 つを登録する。

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 手順 2 のトークン |
| `CLOUDFLARE_ACCOUNT_ID` | 手順 3 のアカウント ID |
| `AUTH_SECRET` | `openssl rand -hex 32` の実行結果（64 文字の英数字） |

`AUTH_SECRET` はパスキー認証のトークンに署名する鍵である。��意の文字列でなく、このコマンドで作ったものを使うこと。

## 5. 自動デプロイを有効にする

`.github/atomaton/config.yaml` の `deploy:` ブロック（71 行目付近）の `on_merge: []` を書き換える:

```yaml
deploy:
  on_merge:
    - name: production
      commands: ["npm run deploy"]
```

このファイルは `.github/**` 配下の「governed path」で、エージェントがマージできない。変更を push すると PR が出るので、マージは人のクリック 1 つで行う。

## 6. 最初のデプロイ

手順 5 の設定が main に入った直後から、main に何かがマージされるたびに `npm run deploy` が走る（中身は `npm run build && wrangler deploy`）。

手元で先に試すなら、`CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を環境変数に置いて:

```sh
export CLOUDFLARE_API_TOKEN=（手順 2 のトークン）
export CLOUDFLARE_ACCOUNT_ID=（手順 3 のアカウント ID）
npm run deploy
```

成功すると `https://palm-poker.<あなたのサブドメイン>.workers.dev` が表示され、公開 URL が手に入る。

## 7. デプロイ後の確認（残りの人的作業）

- **パスキー** — 公開 URL にスマホでアクセスし、Face ID 等の実認証器での登録・ログインを確認する。workers.dev ドメインでパスキーが使えるかは未検証の項目だった（iOS Safari / Android Chrome のいずれかで確認する）
- **操作感** — 4 つのジェスチャー（押して覗く、ノック＝チェック、チップドラッグ＝ベット、スワイプ＝フォールド）を実際に指で動かして確認する
- **PWA** — ホーム画面への追加と全画面表示を iOS / Android の両方で確認する

## 困ったときに

- `The assets property in your configuration is missing the required directory property.` が出たら、`npm run build` を飛ばして `wrangler deploy` だけを走らせている。`npm run deploy` はビルドを畳んであるので、この 1 コマンドで足りる
- `AUTH_SECRET` がないと、デプロイした環境で認証 API もルームへの接続も 500 で止まる
- デプロイの job は GitHub Actions のログで確認できる（Settings → Secrets と同じ場所から Actions タブへ）
