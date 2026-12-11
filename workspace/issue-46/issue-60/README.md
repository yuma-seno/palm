# Issue #60 の実装（未配送）

対局画面（`/r/<code>`）でブラウザの戻る操作から抜けられないようにする変更です。
実装・テスト・ブラウザでの確認まで終わっていますが、この run の base（`3a413d3`）が
remote の `main` から消えているため push できず、PR を開けませんでした。

- `back-guard.patch` — `3a413d3` を親とする作業ツリーで `git diff HEAD` を取ったもの。
  現在の `main` に当てるなら `git apply back-guard.patch`。
- `back-guard-check.mjs` — 実ブラウザ（headless Chromium + CDP）で戻る操作を確かめる
  スクリプト。`dist/client` を静的配信し、`go()` と同じ pushState + popstate でルームに
  入り、`history.back()` を 5 回、アプリ内の退出、`/stats` の戻る、reload を確かめます。

パッチの中身は `src/backGuard.ts`（履歴の規則と単体テスト）、`src/router.ts`
（`useRoomBackGuard`）、`src/App.tsx`（`RoomRoute` からの呼び出し）、`README.md` です。
