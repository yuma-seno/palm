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
