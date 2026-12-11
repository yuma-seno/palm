# Issue #64 — 開発メモ（後続の run 向け）

- PR #75 は親ブランチ atomaton/issue-46 にマージ済み（2026-12-11）。受け入れ基準はすべて満たし、#64 を close 済み。
- 検証方法: チェックアウトは main のままのため、/tmp/newtree に main の tree + PR #75 の diff（get_pr_diff で取得、`patch -p1` で適用）を作り、palm/node_modules を symlink して vite を port 5200 で立て、headless chrome（`google-chrome --headless=new --screenshot`）で全 21 id を 390x844 で撮影。色は canvas の getImageData で測った（green/gold/warm-white の残存 → 全画面でノイズ程度、緑系最大 264/328320 px）。
- 08p の補助文とスタックの重なり: 実測で補助文の右端 x=278、スタックは x≈330〜 → 重ならず。
- PWA アイコン 3 枚は再生成済み（headless chrome で SVG→PNG、透過 corners、maskable はフルブリード）。コミットされていない — business-docs ブランチの palm/64/ に置いてあるので、だれかが public/icons/ に置く必要がある。
- 環境メモ: attach_file はこの run のトークン種別では 404 で不可。publish_draft は可。delegate の無料枠は枯渇（402）。$HOME 不可書き。
- main と origin/main の shallow クローン由来の差分表示の不具合（sync_branch が diverged と誤判定）は未解消。product code には影響なかった。
