# 状態（#111 / designer, 2026-12-11 ラウンド5）

## 今回やったこと：画面の縦を反転（手前＝下＝手札、奥＝上＝スタック）

前回は手札を上、スタックを下に置いていた。依頼者の指摘「手前遠くが逆」と #85 冒頭
（「プレイヤー画面はお互いにその画面を覗きあってスタックとかベット額…を見る」）から、
奥（上）＝向かいの席が読むもの（スタック・ベット・ボタン）、手前（下）＝自分の手札と
オッズ、中段＝アクション（番の表示・コールライン・チップ）に直した。

座標（390×844 の build.mjs）:
- 奥: 44=コード/席、178=スタック 92px、218=ベット+BTN、300=「あなたの番」/持ち上げ中の額+倍率
- 中: LINE_Y=420（コール 250 は 408 右端）、チップ rest 545 / 持ち上げ 375
- 手前: 手札 116px で y604/596、peek は 96/156・y580/574 と右側にオッズ（636?710）

## 環境（毎回消える）

/tmp/fontwork は run ごとに消える。作り直し:
1. `mkdir -p /tmp/fontwork && cd /tmp/fontwork`
2. node の https で `https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/Variable/OTF/Subset/NotoSansJP-VF.otf`（8.1MB）を保存
3. `npm i subset-font@2`
4. `node build.mjs && node inject.mjs`（順番厳守）→ font.css 抽出 → chromium で PNG

## レンダリング

- 390×844（2x）: palm-home, palm-home-me, palm-join, palm-wait, palm-showdown, palm-table{,-raise,-peek,-wait}
- 844×390（2x）: palm-dealer-wait, palm-dealer
- 1200×1600（1x）: palm-direction
- `node sheet.mjs` → sheet.html → 1300×2103（1x）: palm-screens.png

publish 先は orphan ブランチ business-docs、target は `designs/111/<name>`。

## Round 6 (issue #111) — buttons instead of drag, BTN bigger, chip turned the right way up
- chipStack(): top = y-(count-1)*gap; shadow at y+ry*1.5; side rect from top down
  fill #D8D6CF + left-third #000@.14; rim arcs at top+k*gap (k<count-1);
  top face ellipse at top with 6 pips + inner ring. (Was drawn upside down.)
- tableScreen({status,live,dim,actions:'main'|'raise'|null,bet,btn,peek,raiseAmount}) — no chips, no call line.
- actionRow(): y=410 h=48, pills w=108 at x=24/141/258 (フォールド 12px / コール 250 14px 600 / レイズ 13px).
- raiseRow(): amount 44px at y=300, multiple 11px at 326, presets y=350 h=48 w=78 gap=10
  (x=24/112/200/288), レイズ 750 w=252 at y=414, 戻る w=80 at x=286.
- farBand(): BTN pill rect(302,216,64,30,paper,15) + BTN 13px/700; bet label 10px at (24,240), amount 20px at (66,240); stack 92px at (195,190); stateWord at y=92.
- Direction board: 1200x1600, 9 rules (6-9 = 縦の前後 / 奥は向かいが読める大きさ / 押すだけ / ディーラーは中央).
- No PIL/convert/ffmpeg in this image: crop by rendering an HTML that offsets the SVG in a small window (see crop.html).
