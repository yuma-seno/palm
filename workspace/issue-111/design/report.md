電話の画面は、自分の席だけを映すように作り直しました。コールとレイズは、チップを上へ運ぶ1つの操作にまとめています。場のカードは電話から外し、横向きのボードだけに残しました。10画面を描いて PNG にして見て直しました。一覧が `palm-screens.png`、各画面は `palm-<名前>.svg`（編集する本体）と `.png`（描画したもの）の組で、business-docs ブランチの `designs/111/` に置いています。

![10画面の一覧。ホーム、友達を呼ぶ、参加、着席、対局、レイズ、待ち、ディーラー、ショーダウン、ボード](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-screens.png)

ベットは、下中央のチップの山を上へ運ぶだけです。画面の途中に「コール 250」の点線があります。手前で離せばコール、越えて離せばレイズです。越えた高さが額になります。コールとレイズは別のボタンではなく、同じドラッグの途中と先になりました。

![対局画面。手札の下にコールの点線、下中央にチップとスタックの1,250](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-table.png)

![レイズ中の画面。チップが点線を越え、レイズ750と出ている](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-table-raise.png)

スタックは、隣の席から覗く前提で画面で一番大きな数字にしました。下中央に固定し、チップが上へ動いても数字は動きません。レイズ中も数字は減らず、離した時点で減ります。

「配る」「場を開く」「次のハンドを配る」は、ディーラーの電話の上に白い帯で出します。横向きのボードは表示専用にして、ボタンは置きません。全員が読むものと、各自が持つものを分けました。

![ディーラーの対局画面。上の帯に場を開く](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-table-dealer.png)

場のカードを電話に出すと、自分の手札と場のカードが同じ画面で競い、どちらも小さくなります。場はテーブル中央のボードが担います。方向ボードに6つ目のルールとして足しました。

![横向きのボード。ポットの1,250と場のカード、席番号](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-board.png)

ポットだけは電話にも小さく残しました。レイズの額を決めるのに要るからです。主はボードで、電話のは控えめな写しです。ホームは前回のまま、構造を変えていません。

<details><summary>ほかの画面（番を待つ対局・着席待ち・参加・ショーダウン）と、方向ボード・前回との比較</summary>

![自分の番を待つ対局画面。コールの線とチップが暗くなっている](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-table-wait.png)

![着席して配るのを待つ画面。3番に着席しました、配るのボタン](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-wait.png)

![QR を枠に入れる参加画面](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-join.png)

![ショーダウン。A♠ K♥ のフラッシュ、+375、次のハンドを配る](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-showdown.png)

![デザインの方向ボード。6つのルール、色、書体、カードの裏](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-direction.png)

![いまの対局画面と、提案を並べた比較](https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/palm-compare-table.png)

</details>

実機では見ていません。390×844 のブラウザ描画だけです。ドラッグの吸着と触覚は「線を越えたらレイズ」までで、細かいスナップは設計していません。ベットが無いときのチェックは、同じ線が「チェック」に変わってタップで成立する案ですが、画面は描いていません。フォールドは既存のスワイプのままで、見直していません。朱色と書体は提案のままです（Offsuit は SF Pro 前提で、ここでは Noto Sans JP が代わりです）。

この構造で進めてよいか、決めてほしいです。特に、コールを線にしてレイズをその先にする1本のドラッグは、ゲームの感触を変えます。ここは実機で触って決めてください。返事が無ければ、この構造で実装に進んでよいものとして扱います。実装に入るなら、コールとレイズのボタンを消す差分が要ります。ボードからボタンを外す差分も要ります。

@yuma-seno
