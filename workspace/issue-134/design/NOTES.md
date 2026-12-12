# designs/134 作業メモ（designer）

## 何をしているか
issue #134「席の移動の機能が欲しい」のUIデザイン。実装はまだ無い。SVGはモックで、
`build2.py` が `ref/` の設計ファイル（designs/111）を編集して `out2/` に書き出す。

## 再生成のしかた
    cd /tmp/atomaton-workspace/design
    python3 build2.py                     # out2/*.svg（11枚）
    python3 -m pip install --target /tmp/py fonttools brotli   # /tmp/py は毎回消える
    PYTHONPATH=/tmp/py python3 get_fonts.py "$(cat corpus.txt)"  # 不足のサブセット取得（workspace内）
    PYTHONPATH=/tmp/py python3 gen_font_extra.py "$(cat corpus.txt)"
    python3 build2.py && python3 verify.py   # 豆腐チェック（palm-cmap.json を使うので fontTools 不要）

`ref/palm-*.svg` は設計原本。`fonts/` は Noto Sans JP のサブセット（workspace内なので残る）。
描画は headless chromium:

    chromium --headless --no-sandbox --disable-gpu --hide-scrollbars \
      --force-device-scale-factor=2 --window-size=390,844 \
      --screenshot=<abs path>.png file://<abs path>.svg

`file://` は絶対パスでないと落ちる。390x844 の画面は 780x1688、盤面シートのみ 780x1440 で描く。
PNG のバイト列は2回描いても一致する（再現する）。

## 決まったこと（v2、公開済み）
- 席を移動: 上段右の「3番」をボタンに（高さ30、シェブロン）。押すとシート。移動待ちは「3番→7番」。
- 席の印: 空席=輪 / 人がいる=面 #2A2A2E（新しい値） / 今いる=紙の面 / 移る先=朱の輪+halo。
- 押せないものは40%（ActionButton は現状 disabled で見た目が変わらない、という追加提案）。
- ルール: 離席はハンドを持っていないときだけ。復席はBB待ち。BB待ちは回転に入れて配るのだけ止める、
  2人卓の詰まりに注意、オールインも離せる、`setAway` のフォールド経路は不要になる。

## 公開済み（business-docs ブランチ designs/134/）
- palm-table-move / -move-pending / -folded / -peek / palm-seat-move / palm-away-states（v2 一式）
- palm-away-above / -toprow / -corner / -corner-away（離席ボタンの置き場所の候補3つ＋復席）

## 決着（2025-12-12）
離席ボタンは **右上の角（席番号の下）** に決定（@yuma-seno）。`away_control()` の既定が
右24 / 上74 / 高さ36 になった。move / pending / folded を再生成して差し替え済み。
シート表示中と覗き中は離席ボタンを出さない（シートの絵には入っていない）。

開発は atomaton に移譲済み。実装に渡した要件はコメント（issue #134）に書いた。
実装が入ったら、デザインとの差分（席の印の色、40%の disabled、BB待ちの語）を確認する。

## 注意
- `palm-table-folded.png` は raw.githubusercontent が古い版（右下ボタンの時代）を返し続けた。
  ブランチ上の SVG は新しい版と一致するので、コミットは正しい。CDNキャッシュの疑い。
- 生成物は `build2.py` から決定的に再生成できる（out2 の SVG は容量が大きいので消してよい）。
