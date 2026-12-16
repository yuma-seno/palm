# Palm Poker

[![Atomaton Validate PR](https://github.com/yuma-seno/palm/actions/workflows/atomaton-validate-pr.yml/badge.svg)](https://github.com/yuma-seno/palm/actions/workflows/atomaton-validate-pr.yml)
[![Atomaton Deploy](https://github.com/yuma-seno/palm/actions/workflows/atomaton-deploy.yml/badge.svg)](https://github.com/yuma-seno/palm/actions/workflows/atomaton-deploy.yml)

[English](README.md) | 日本語

**全員のスマホを机に置いて遊ぶ、リアルタイムのテキサスホールデム。** ハンドを持つのは 1 つの部屋で、各スマホは自分の席の画面を描きます。自分の手札・場のカード・ベット・自分の番が見え、他の人の手札は誰にも見えません。

| ホーム | 席を選ぶ | 自分の番 |
| :---: | :---: | :---: |
| [<img src="docs/screenshots/home.png" width="230" alt="ホーム画面">](docs/screenshots/home.png) | [<img src="docs/screenshots/seat-select.png" width="230" alt="席を選ぶ画面">](docs/screenshots/seat-select.png) | [<img src="docs/screenshots/table.png" width="230" alt="対局画面（自分の番）">](docs/screenshots/table.png) |

| レイズシート | ショーダウン |
| :---: | :---: |
| [<img src="docs/screenshots/raise.png" width="230" alt="レイズシート">](docs/screenshots/raise.png) | [<img src="docs/screenshots/showdown.png" width="230" alt="ショーダウンの結果">](docs/screenshots/showdown.png) |

予備の端末を横向きに置くと、場のカードとポットを映すディーラーボードになります（任意）。

[<img src="docs/screenshots/dealer.png" width="620" alt="ディーラーのボード">](docs/screenshots/dealer.png)

スクリーンショットは開発用ギャラリーで撮った、**日本語表示**のものです。アプリ自体は 6 言語に対応しています（[対応言語](#対応言語)）。

## 特徴

- **ロビーのない、卓だけの作り。** 卓を開くと 10 席の部屋ができます。4 文字のコードか QR を共有すれば、開いた人が席を選びます。
- **パスワードなし。** アカウントはパスキー（WebAuthn）です。共有リンクからアカウントなしのゲストとして座ることもできます。
- **ルールはサーバー側。** 部屋ごとの Durable Object がデッキ・ベット・ポットを持ち、席ごとに見てよい範囲だけを切り出して送ります。
- **アプリとして入れられる。** Service Worker が枠をキャッシュするので、ホーム画面からすぐ開けます。ハンド自体は部屋のものなので、ネットワークが必要です。
- **6 言語のインターフェース**。ブラウザの言語から選ばれます。

## Quick start

Node.js 22.12 以上が必要です。

```sh
npm install
printf 'AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" > .dev.vars
npm run dev        # http://localhost:5173/
```

`AUTH_SECRET` はセッショントークンの署名に使います。`.dev.vars` がないと、認証 API もルームへの接続も 500 を返します。開発サーバーが全体を動かします（Worker・Durable Object・D1 が Vite の中で動くので、`wrangler dev` は不要です）。

1. <http://localhost:5173/> を開き、「**卓を開く**」を押してパスキーを登録します。登録とログインは同じ操作です。
2. 卓のかたちを選びます（ディーラーなし＝全員のスマホで進める／ディーラー端末を使う）。
3. 卓のコードか QR を共有します。他の人は `/r/<code>` を開くか、「**卓に入る**」で QR を読んで席に座ります。ゲストはアカウント不要です。
4. 2 人以上が座ったら、最初のハンドを配って遊びます。

## 基本の使い方

- アプリが作る卓は、ブラインド 2/5・ビッグブラインドのアンティ 5・10 席・最初のスタック 800 です。
- ディーラーなしの卓では、座っている誰かが最初のハンドを配ります。以降は、ショーダウンなしで終わったハンドは部屋が自動で配り、ショーダウンで勝った席が次を配ります。ディーラー端末がある卓では、ボードの配るボタンで始めます。
- ショーダウンでは、各席が自分の手札を「**オープン**」で見せるか、負けている手を「**マック**」で伏せたまま捨てます。数秒後に部屋が結果を出します。
- 「**離席**」は席とチップを残したまま席を外す操作、「**退出**」は席を返す操作です。チップがなくなった席は、リバイするか席を出ます。

ルールと時間の細部は [`docs/play.md`](docs/play.md) にあります。

## 仕組みの概要

```mermaid
flowchart LR
  P1["スマホ（席 1）"] <-->|WebSocket| R
  P2["スマホ（席 2）"] <-->|WebSocket| R
  D["ディーラーボード（任意）"] <-->|WebSocket| R
  subgraph CF["Cloudflare Worker"]
    R["Room Durable Object<br/>部屋コードごとに 1 つ<br/>ゲームの状態を持つ"]
  end
  R --- G["game/<br/>純粋なルール"]
  R -->|ハンドの結果| DB[("D1<br/>アカウント・パスキー・成績")]
```

各端末は部屋の Durable Object と WebSocket でつながります。部屋が `game/` のルールを適用し、各端末に見てよい範囲の状態を送ります。詳しくは [`docs/architecture.md`](docs/architecture.md) を見てください。

## 対応言語

インターフェースは `en`・`ja`・`zh-Hans`・`ko`・`es`・`pt-BR` の 6 言語に対応しています（`src/i18n/languages.ts`）。既定は `en` です。言語は、localStorage の `palm.language` があればそれ、なければブラウザの言語設定、それも当たらなければ `en` で決まります。**言語を切り替える画面はまだありません**。実際にはブラウザの言語に従います（`saveLanguage` は実装がありますが、呼ぶのはテストだけです）。

## ドキュメントの言語方針

英語の [`README.md`](README.md) が正で、この `README.ja.md` は同じ章立ての日本語版です。どちらも、導入と基本の遊び方は単体で読めます。`docs/` 以下のページは**日本語で書いており**、英訳はまだありません。英語 README は詳細として、これらのページへリンクします。

## 行き先

| やりたいこと | 読むページ |
| --- | --- |
| ルールと各画面を知る | [`docs/play.md`](docs/play.md) |
| セットアップ・テスト・ロケール追加 | [`docs/develop.md`](docs/develop.md) |
| `game/`・`worker/`・`src/` の構造を知る | [`docs/architecture.md`](docs/architecture.md) |
| WebSocket プロトコルでクライアントを書く | [`docs/protocol.md`](docs/protocol.md) |
| Cloudflare へデプロイする | [`docs/deploy.md`](docs/deploy.md) |

docs の目次は [`docs/README.md`](docs/README.md) です。
