# ドキュメント刷新の計画（#316 の作業用。最後の子 issue が削除する）

## 親 issue #316 の決定事項（全兄弟共通）
目的: README を LP 化し、詳細は目的別の `docs/` に 1 ページ 1 目的で作り直す。既存の章立て・文章は前提にせず、再利用するのは **最新コード（`game/` `worker/` `src/` `package.json` `wrangler.jsonc` `scripts/` `.github/atomaton/config.yaml`）で裏を取れた事実だけ**。旧記述が古ければ捨てる。

### 言語方針（確定）
- `README.md`（英）= 正。`README.ja.md` = 同じ章立ての日本語版（片方だけに載る節を作らない）。どちらも導入・スクリーンショット・Quick start・基本の使い方を単体で完結させる。
- `docs/*.md` は日本語で書く（既存内容と保守者の言語に合わせる）。英語 README は各 docs へリンクし、冒頭近くで「詳細は日本語」と明記する。docs の英訳は今回の範囲外。
- アプリの対応言語は実装が正: `src/i18n/languages.ts` の `LANGUAGES`（en, ja, zh-Hans, ko, es, pt-BR の 6 言語）。既定は en、保存キー `palm.language`、ブラウザ言語から自動選択。切替方法と、スクリーンショットがどの言語かは `src/i18n/` と `docs/screenshots` を実際に確認して書く。旧 README の「インターフェースは今は日本語」は誤り。

### 新しい目次（ファイル名は固定。相互リンクはこのパスで張る）
| パス | 目的 |
|---|---|
| `README.md` / `README.ja.md` | LP: 一言説明・特徴・画面・Quick start・基本の使い方・仕組み概要図・行き先 |
| `docs/README.md` | docs の目次（目的別の行き先、言語方針） |
| `docs/play.md` | 遊び方とルール（画面・操作・席移動・離席・リバイ・ショーダウン等、ブラインド設定、タイミング） |
| `docs/develop.md` | 開発の始め方（セットアップ、npm scripts、ディレクトリ構成、開発用ギャラリー、テスト、i18n へのロケール追加、atomaton 開発基盤） |
| `docs/architecture.md` | `game/` `worker/` `src/` の責務、部屋・Durable Object・端末の関係図、入室〜着席〜1 ハンドの流れ、認証・ゲスト、PWA/オフライン |
| `docs/protocol.md` | WebSocket プロトコル（メッセージ、状態フィールド、タイミング、座席規則）、ハンド状態遷移図 |
| `docs/deploy.md` | デプロイ運用（Cloudflare・シークレット・CI・手元デプロイ・トラブル）を作り直したもの |

### 旧→新の対応表
| 旧 | 新 |
|---|---|
| README.md Screenshots / Quick start | README.md（LP 内） |
| README.md How a table runs / Architecture | README.md に概要図、詳細は `docs/architecture.md` |
| README.md Development | `docs/develop.md`（README は最短コマンドのみ） |
| README.md Deployment / Documentation | `docs/deploy.md` / `docs/README.md` |
| README.ja.md スクリーンショット | README.ja.md（LP 内） |
| README.ja.md 開発・置き場所・開発用ギャラリー・atomaton | `docs/develop.md` |
| README.ja.md 画面・トップ・戻る操作・ショーダウンのオープン・操作・席の移動・離席・飛んだとき・ボード | `docs/play.md` |
| README.ja.md 認証・ゲスト・オフライン | `docs/architecture.md`（メッセージ/エンドポイントの細部は `docs/protocol.md`） |
| README.ja.md ルームと WebSocket | `docs/protocol.md` |
| README.ja.md デプロイ / docs/deploy.md | `docs/deploy.md` |

### 図
GitHub がそのまま描画する Mermaid（```mermaid）で書く。画像ファイルは増やさない。既存スクリーンショット `docs/screenshots/*.png` は活かす。

### 進め方の共通ルール
- 旧 `README.md` / `README.ja.md` / `docs/deploy.md` の内容は、担当ページが引き取る分を最新コードと照合して移す。**旧 README の削除・書き換えは行わない**（最後の兄弟 issue が担当。ただし `docs/deploy.md` は担当 issue が書き換えてよい）。
- 担当外のページへのリンクは上表のパスで張る（まだ無くてもよい）。
- 事実がコードと食い違い、旧記述を捨てた場合は PR 本文に「旧記述 → 実装」を列挙する。
- 検証: 書いたコマンドは `package.json` の scripts と一致、Mermaid は構文を目視確認、相対リンクは実在パスを `ls` で確認。コードは変更しない。
