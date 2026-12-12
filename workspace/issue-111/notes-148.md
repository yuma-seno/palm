# #148 成績: 描画比較のしかた（次の run 用）

designs/111 の SVG/PNG は `design2/`（designer の run が置いたもの）。PNG は 390x844 @2x。

## 描画

```
cd /home/runner/work/palm/palm && npm run dev -- --port 5199
FONTCONFIG_FILE=/tmp/fonts/fonts.conf /usr/bin/chromium --headless=new --no-sandbox \
  --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
  --window-size=390,844 --virtual-time-budget=5000 \
  --screenshot=/tmp/atomaton-workspace/shots/after-12.png "http://localhost:5199/dev/?s=12"
```

ギャラリーは `/dev/?s=12`（`/` ではなく `/dev/`）。フォント Noto Sans JP は環境に無いので
`/tmp/fonts/NotoSansJP.ttf`（google/fonts の variable TTF）を fontconfig で読ませている。
Pillow は `/tmp/venv/bin/python`。

## 比較

`compare.py`（成績）と `compare-sheet.py`（i シート）が both 画像の各 ROI の ink bbox を出す。
2026-12-12 の実測: カード矩形・リング・バー溝・目盛り・折り畳みバーは 0–1.5px 一致。
残差は文字の ink 下端で 1px 程度（フォント差）。

シートの 3 行ケース: `--window-size=200,844` で定義が 3 行になり、シート上端が 30px 上がり、
閉じるボタンは下端から 48 のまま、本文とボタンの間は 36 以上（実測 37〜44）。
