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

## 未決
離席ボタンの置き場所。v2 は右下（アクション行の下）だったが「気持ち悪い」と言われ、
候補3つを出した：アクション行の上 / 上段の行（ブラインドと席ボタンの間、窮屈） / 右上の角（推奨）。
決まったら `build2.py` の `away_control()` の既定を差し替えて全画面を再生成する。
