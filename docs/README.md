# ドキュメントの目次

Palm Poker のドキュメントです。入口とクイックスタートはリポジトリ直下の [`README.md`](../README.md)（英語、正）と [`README.ja.md`](../README.ja.md)（日本語）にあります。

## 言語方針

- ルートの `README.md`（英語）が正で、`README.ja.md` は同じ章立ての日本語版です。
- このディレクトリのページは**日本語**で書きます。英訳はありません。
- アプリのインターフェースは 6 言語（`en`・`ja`・`zh-Hans`・`ko`・`es`・`pt-BR`）に対応し、ブラウザの言語から選ばれます。スクリーンショットは日本語表示です。詳しくは [`architecture.md`](architecture.md#多言語i18n) を見てください。

## 目的別の行き先

| 目的 | ページ |
| --- | --- |
| 遊ぶ（ルール、画面、席、リバイ、タイミング） | [`play.md`](play.md) |
| 開発を始める（セットアップ、scripts、テスト、ロケール追加） | [`develop.md`](develop.md) |
| 仕組みを知る（`game/`・`worker/`・`src/`、部屋と Durable Object） | [`architecture.md`](architecture.md) |
| プロトコルを知る（WebSocket、状態フィールド、状態遷移、エラー） | [`protocol.md`](protocol.md) |
| 運用する（Cloudflare、シークレット、CI、トラブル） | [`deploy.md`](deploy.md) |
