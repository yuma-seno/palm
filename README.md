# Palm Poker

全員のスマホを机に置いて対面で遊ぶ、リアルタイムポーカーの PWA です。

ゲームのルール・ルームの状態・パスキー認証と、対局の画面（デザイン 01〜12）・押す操作と手札を覗く動作・ルームの WebSocket クライアント・PWA のシェルまでが入っています。画面が読む state はルームが送るものそのもので、形は `game/engine.ts` の `ClientState` に 1 つだけ書いてあります（`src/game.ts` はそれを `TableState` として読みます）。ルームは `POST /api/rooms` で作り、`/r/<code>` で入ります。トップはログイン状態で 2 つに分かれ、`/` がアカウントのない人の入り口、`/me` がログイン後のトップです。

## 開発

必要なもの: Node.js 22.12 以上（npm が付いてきます）

```sh
npm install
npm run dev        # http://localhost:5173/
```

`npm run dev` は Vite の開発サーバーを 1 本立ち上げるだけで、ページ・Worker・Durable Object・D1 がその中で動きます（[@cloudflare/vite-plugin](https://developers.cloudflare.com/workers/vite-plugin/) がまとめてくれます）。別に `wrangler dev` を走らせる必要はありません。

| コマンド | 何をするか |
| --- | --- |
| `npm run dev` | 開発サーバー |
| `npm test` | vitest（Worker ランタイム・D1・Durable Object をそのまま使う）。`test/` が Worker 本体、`game/` がポーカーのルール。`AUTH_SECRET` はテストが自分で与えるので `.dev.vars` は要りません |
| `npm run typecheck` | `tsc --noEmit`（`src` / `worker` / `game` / 設定ファイル。`test` は `worker` 側で見ます） |
| `npm run build` | `vite build`（`dist/client` と `dist/palm_poker`） |
| `npm run deploy` | ビルド → D1 の用意とマイグレーション（`scripts/provision.mjs`）→ `wrangler deploy`。Cloudflare 側の設定は [`docs/deploy.md`](docs/deploy.md) |

### 置き場所

- `src/` — 画面（React）
- `game/` — ポーカーのルール。純 TS で、Worker にもソケットにもストレージにも依存しません（使うランタイムの機能は `crypto.getRandomValues` だけ）
- `worker/` — Cloudflare Worker 1 本。`worker/index.ts` が入口、`worker/auth/` がパスキー認証、`worker/room.ts` がルームごとの Durable Object `Room`
- `wrangler.jsonc` — Durable Object・D1・静的アセットのバインディング
- `scripts/provision.mjs` — デプロイの前に D1 データベースを用意し、その id をビルド済みの設定に書き込む

### 画面

| 画面 | 場所 | 何が出るか |
| --- | --- | --- |
| 01 ホーム（ログインなし） | `src/screens/Home.tsx` | 卓に入る（QR・4 文字のコード）と、パスキーで開く卓 |
| ログイン後のトップ | `src/screens/Me.tsx` | 卓を開く・卓に入る・成績 |
| 成績 | `src/screens/Stats.tsx` | VPIP など 10 項目の値・定義・理想値 |
| 03 参加 | `src/screens/JoinScan.tsx` | カメラで QR を読む／コードを手入力 |
| 04a 席を選ぶ | `src/screens/SeatSelect.tsx` | 10 席のスタジアム型の卓。空席は輪郭、着席済みは面、押した席が朱 |
| 04 着席待ち | `src/screens/SeatWait.tsx` | 席に着くまでの待ち。同じ卓の形で、自分の席が朱 |
| 05〜08 対局 | `src/screens/Table.tsx` | ベット・スタック・バッジ・手札・アクションを 1 枚で兼ねる。離席は自分の数字の下 |
| ディーラー（ボード） | `src/screens/Dealer.tsx` | 参加コードと QR、場のカードとポット。卓を立てるとここが開く。横向きに置いて使う |
| 09 ショーダウン | `src/screens/Showdown.tsx` | 役・収支・スタック・ボード・手札、退室する（ディーラーと、ショーダウンを勝った席は「次のハンドを配る」） |
| 11 アカウントの誘導 | `src/screens/AfterGame.tsx` | 対局のあとに出すパスキー登録の案内 |

### トップ

`/` はアカウントのない人の入り口で、`/me` はログイン後のトップです。どちらを出すかはパスキーの有無で決まり、ログイン済みで `/` を開いても `/me` と同じ画面になります（`src/App.tsx`）。振り分けをリダイレクトにしていないのは、`go()` が履歴を 1 つ積むため、戻るボタンが `/` と `/me` の間で跳ねるからです。

対局を終えて退室すると、`palm.afterGame` に印が付きます（`src/afterGame.ts`）。アカウントを持たないまま `/` に戻った人は、そこからパスキー登録の案内を受け取ります。印を付けるのはハンドが配られたルームから退室したときだけなので、アプリを開いただけのトップ訪問では案内は出ません。

### ルームの戻る操作

対局画面（`/r/<code>`）とディーラー画面（`/r/<code>/dealer`）はブラウザの戻るで抜けません。ルームに入ったときに履歴へ自分の URL をもう 1 つ積み、`popstate` で戻ってきたらそれを積み直します（規則は `src/backGuard.ts`、履歴を触るのは `src/router.ts` の `useRoomBackGuard`）。積み直すとき戻った先の履歴は捨てられるので、戻るを連打しても履歴は増えません。iOS Safari のエッジスワイプも Android の戻るも `popstate` として届くため、同じように留まります。出るのはアプリの中の操作（ショーダウンの「退室する」、ディーラー画面の「解散」、着席待ちの退出）だけで、これらは今までどおり `go(path.home)` で出ます。他の画面の戻るは変わりません。

ディーラーのアカウントも共有リンク `/r/<code>` からそのまま席に着けます。役割はアカウントではなく接続ごとに決まるので、ディーラー画面は同じ人が開いても `view=dealer` を付けた別の接続として卓を受け取ります。席に着いたディーラーの対局画面には、ボードと同じ「配る」「場を開く」が出ます（他のプレイヤーの画面には出ません。文言と出し分けは `src/dealerMove.ts`）。ディーラーのいないルームには配る人がいないので、ルームが自分で配らない最初のハンドの「配る」だけが、着席している全員の画面に出ます（`game/engine.ts` の `startsFirstHand`）。

### 操作

| 操作 | 何が起きるか |
| --- | --- |
| 手札を押さえる | めくる。離すと戻る（160ms、札の上辺を軸に倒れる）。めくっているあいだ、役の確率が手札の左に出る |
| フォールド / コール（チェック）を押す | そのまま送る。確認はありません |
| レイズを押す | レイズシートが下から上がる |
| 目盛りを横に払う | 額が動く。左端が最小レイズ、1/2 ポット（基準）が初期位置、2 ポットが幅の 7 割、右端がオールイン |
| −5 / −1 / +1 / +5 を押す | 額をチップ単位で刻む。最小レイズより下、オールインより上へは行きません |
| レイズ / 戻るを押す | その額を送る／シートを閉じる |

卓そのものはドラッグを受けません。額を運ぶ操作も確定ラインもなく、指を離した場所で何かが決まることはありません（issue #121）。

レイズの額は `src/table/raise.ts` が持ちます。目盛りはポット比で、1/3・1/2（基準・初期位置）・1・1.5・2 ポットを並べ、2 ポットが幅の 7 割、そこから右はオールインまでのびます（`stepPosition` が位置、`raiseAmount` がその位置の額、`raiseReference` が基準）。割合はコール後のポット（中央のチップ＋コール額）に対する額で、最小レイズとスタック上限はそのまま守るので、割合がそこへ届かない場面では額がその端に留まり、浅いスタックではバー全体が最小レイズからオールインに縮みます。ポット比は`基準 750・ポット比 0.5`のようにシートに出すので、目盛りの数字を読まなくても意図した額かどうか分かります。

押したことは振動と音（`src/haptics.ts` / `src/sound.ts`）で返します。触覚は補助で、iOS では鳴りません。画面はルームから返ってきた state で書き換わるので、押した瞬間に手元で額が動くことはありません。

配る・めくる・アンティの速さは `src/table/motion.ts` が持ちます。designs/111 の palm-motion の値そのままで、ここでは丸めていません（速さの最終調整は実機で行う前提です）。アンティとブラインドは 240ms の一拍で、SB が 80ms、BB が 160ms に前へ出ます。アンティは BB の数字に足さずポットへ入るので、BB のベットは 5 で、10 にはなりません。配るのは 1 枚 120ms で、2 枚目は 60ms 後に卓の中央を出るので、2 枚とも落ち着くのは 180ms です。めくるのは 160ms で、上辺を軸に 80ms ずつ、裏が倒れてから表が降ります（数字は右下にあるので、倒れきる前から読めます）。1 つの動きが終わってから次を始めるので、配るのはブラインドの一拍が終わってからです。

`prefers-reduced-motion: reduce` のときは、ブラインド・配る・めくるの動きを出さず、その場で切り替えます。レイズシートのせり上がりも同じです（`src/ui/usePrefersReducedMotion.ts`、`src/table/motion.ts` の `timings`）。

### 席の移動

空いている席へ移れます。移動はいつでも受け付けますが、適用されるのは次のハンドを配る直前です。ハンドが動いていないあいだ（`waiting` と `showdown`）はその場で移ります。席といっしょにスタックも移り、`playerId` は変わりません。`joinSeat` のような初期スタックの補充はしません（`game/engine.ts` の `requestMove`）。

保留中の移動は占有ではありません。移動先は空席のまま扱うので、そのあいだに他の人が座れます。座られたら次のハンドの境目で移動を取りやめ、元の席に残ります。二人が同じ席を頼んだときは、どちらにも渡しません。ハンドが終わるときに `hand_players` へ `seat` と `position` を書くので、席はハンドの途中では動かしません（`worker/room.ts`）。

保留中の移動は自分で取りやめられます。対局画面で席を開き、いま頼んでいる席をもう一度選ぶと、確定のピルが「移動をやめる」になり、押すと要求が消えます（`src/table/move.ts`）。

### 離席

対局画面の自分の数字の下に「離席」があります。押すとすぐに離席し、確認はありません（席もチップもそのまま残るので、聞くことがありません）。離席した席は、そのあいだに配られるハンドから外れます。

離席できるのは、手を持っていないときだけです。配られていない席、フォールドした席、オールインしている席は離席できます。オールインは降りる判断がないので手はそのまま残ります。手を持ったまま送ると `in_hand` で断られ、状態は変わりません。押せるかどうかは `state` の `canAway` が持ちます。

離席したままハンドが終わるとショーダウン画面になりますが、そこにも「復席」があります。離席はルームの状態なので、ハンドの進行中でも、画面を閉じて再接続しても変わりません。

復席した席は、すぐにブラインドの回転へ戻りますが、配られるのはビッグブラインドがその席に回ってきたハンドからです。回転から外すとビッグブラインドが永久に来ないので、回転には入れ、配るのだけ止めています（`startHand`）。待っているあいだは `state` の `waitingForBigBlind` が `true` です。2人卓で待っている席があるときは、片方を配らないとハンドが始まらず、ボタンはハンドを配ったときにしか動かないためビッグブラインドが来ません。このときだけ、待っている席も配ってハンドを進めます。

離席は自分の `state` にだけ載ります。プレイヤー画面は自分の情報だけを描いて他人の席を並べないので、他の席に「離席中」は出ません。ディーラー画面も同じで、離席は見えません（その席は次のハンドに配られず、`dealer_state` では `inHand` が false の席として見えます）。

### ボード

コミュニティカードは、ディーラー画面とショーダウン画面で同じ並びにします（`src/ui/Board.tsx`）: 5 枠を等間隔で、重ねず、配られる前から破線で置くので、ストリートが進んでも帯の高さもカードの位置も動きません。

ショーダウン画面では、自分の役に使われたボードのカードが 8px 浮きます。2 枚の手札と合わせて 5 枚になる札を `game/hand.ts` の `bestFive` が選び、ボードの何枚目かを `src/dealerBoard.ts` の `usedOnBoard` が返します。フォールドで終わったハンドは役を読んでいないので、ボードは浮きません。ディーラー画面は各席の手札を受け取らない（`DealerState`）ので、ボードのどのカードが役に使われたかは分からず、浮くカードはありません。

### 認証

認証はパスキーだけで、パスワードもメールアドレスも持ちません。資格情報は D1 の `users` と `passkey_credentials` に保存します（`migrations/0001_auth.sql`）。確認が通ったあとは HMAC で署名したトークンを返し、サーバー側にセッションは保存しません。

署名鍵は Worker シークレット `AUTH_SECRET` です。ローカルではリポジトリ直下の `.dev.vars` に置きます（`.dev.vars*` はコミットされません）。32 文字以上が要ります。

```sh
printf 'AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" > .dev.vars
```

`AUTH_SECRET` がないと、認証 API もルームへの接続も 500 で止まります。

登録とログインは同じ操作です。どちらも `options` で認証器への依頼を作り、`verify` でその答えをトークンと交換します。

| エンドポイント | 本文 | 応答 |
| --- | --- | --- |
| `POST /api/auth/register/options` | `{ displayName? }`（省略できます） | `{ options, challengeToken }` |
| `POST /api/auth/register/verify` | `{ response, challengeToken }` | `{ token, user: { id, displayName } }` |
| `POST /api/auth/login/options` | なし | `{ options, challengeToken }` |
| `POST /api/auth/login/verify` | `{ response, challengeToken }` | `{ token, user: { id, displayName } }` |

`options` はそのまま `@simplewebauthn/browser` の `startRegistration` / `startAuthentication` に渡せます。`challengeToken` はチャレンジと有効期限を署名して持たせたもので、`verify` にそのまま返してください。

ホーム画面には名前の入力欄がないので、`displayName` は省略できます。省略すると `Player 1A2B` のような名前になります。

トークンの寿命は 30 日、チャレンジは 5 分です。期限が切れたら、同じパスキーの操作でもう一度発行してください。

### ゲスト

アカウントを持たない人も、QR か部屋のコードから着席できます。`POST /api/guest` が `{ token, expiresAt }` を返し、これがその人のすべてです。`users` には何も書かず、ルームから見れば `guest:<uuid>` という id の 1 人にすぎません（`worker/auth/token.ts`）。署名も寿命もセッションと同じで、`expiresAt` は期限切れのトークンをブラウザが捨てるために `Date.now()` の値で返します。

クライアントはトークンを localStorage の `palm.guest` に置き、`palm.session` があればそちらを優先します。再接続も同じトークンで行うので、再読み込みしても同じ席に戻ります。ルームの作成（`POST /api/rooms`）はアカウントのもので、ゲストのトークンでは 403 になります。

### ルームと WebSocket

`POST /api/rooms` に `{"smallBlind":25,"bigBlind":50,"seats":6}` を送ると、4 文字のコードとその設定が返ります（201）。トークンがないと 401、卓として成り立たない設定は 400 `invalid_settings` です。コードが既に使われていれば別のコードで作り直し、それが 8 回続けば 503 `no_room_code`、ルームを起動できなければ 502 `room_not_created` を返します。コードは `ABCDEFGHJKMNPQRSTUVWXYZ23456789` から 4 文字で、読み違えやすい `0`・`1`・`I`・`L`・`O` は入りません。画面はこのコードで `/r/<code>` を開き、そこから接続します。ルームを作った人はそのルームのディーラーで、ディーラー画面 `/r/<code>/dealer` を開きます。ディーラーのアカウントも共有リンクから席に着けます。

`GET /api/rooms/:roomId/ws` に WebSocket でつなぐと、`roomId` に対応する `Room` に届きます。トークンがない接続は 401 になります。トークンはクエリの `token` か、`Authorization: Bearer <token>` で渡します（ブラウザの WebSocket はハンドシェイクにヘッダを付けられないので、実際はクエリを使います）。

プロトコルは JSON です。

- 接続すると必ず 1 通スナップショットが返ります。既定はプレイヤー向けの `{"type":"state","state":{...}}` で、接続 URL に `view=dealer` を付けるとルーム全体の `{"type":"dealer_state","state":{...}}` になります。ただしそれはルームを作ったアカウントの接続だけで、他のアカウントが付けてもプレイヤー扱いのままです。再接続の復帰はこの 1 通で完結します
- 席に着くには `{"type":"join","seat":0}`（seat は 0〜8）。埋まっている席を頼むと `{"type":"error","code":"seat_taken"}` が返るので、次の席を頼み直します。ルームを作った人も同じように席に着けます
- アクションは `{"type":"action","action":"check|call|bet|fold|allin","amount":n}`。レイズは `bet` で、`amount` はそのラウンドで自分が置く合計額（例: 20 がベット済みのところで 60 に上げるなら `amount: 60`）
- 離席と復席は `{"type":"away","away":true}` と `{"type":"away","away":false}` です。席とチップはそのまま残り、離席中に配られるハンドには配られません。離席できるのは手を持っていないとき（配られていない・フォールドした・オールイン）だけで、手を持ったまま送ると `in_hand` で断られます。復席した席はビッグブラインドが回ってくるまで配られず、そのあいだ `state` の `waitingForBigBlind` が `true` です。離席中に `action` を送ると `not_your_turn` で断られます（ルール側でも、離席した席の番は来ません）
- 席の移動は `{"type":"move","seat":3}` です。空席ならいつでも受け付け、ハンドが動いていないあいだはその場で移り、動いていれば次のハンドを配る直前に移ります。受付の答えは本人に `{"type":"move","status":"applied"|"pending","from":0,"to":3}` で届き、適用されたことは全員に `{"type":"move_applied","from":0,"to":3}`、保留が取りやめになったことは本人に `{"type":"move_cancelled","from":0,"to":3,"code":"seat_taken"}` が届きます。埋まっている席は `seat_taken`、範囲外は `seat_out_of_range` で断ります
- 保留中の移動は `{"type":"move","seat":null}` で取りやめます。seat を省いた場合は範囲外として断るので、取りやめは `null` を明示します。取りやめは席を動かさないので、全員に状態が送り直されるだけです（`state` の `moveTo` が `null` になる）。保留が無いときに送っても断りません
- ディーラーの操作は 3 つです。`{"type":"dealer","action":"deal"}` でハンドを配り、`{"type":"dealer","action":"reveal"}` でベットが締まったストリート（フロップ・ターン・リバー）を開き、`{"type":"dealer","action":"close"}` で卓をお開きにします。お開きでは全員に `{"type":"room_closed"}` が届いたあと接続が閉じ、そのコードはもうルームになりません（同じコードへの接続にも `room_closed` が返ります）。権限は接続ではなくアカウントで決まるので、席に着いたディーラーの接続からも送れます。ルームの最初のハンドはどちらのモードでもルームが自分では配らないので、手で送る `deal` はその 1 手と、役で勝負した手のあとの `deal` です。ディーラーのいないルームでは最初のハンドの `deal` だけが着席しているプレイヤーから送れます（`reveal` と `close` は送れません）。役で勝負した手のあとの `deal` は、その手を勝ち取った席からも送れます。それ以外が送ると `{"type":"error","code":"not_dealer"}` で、状態は変わりません
- 退室は `{"type":"leave"}`。socket をただ閉じるのは切断で、席は再接続のために残りますが、`leave` は席を返します。ハンドの途中で退室するとフォールド扱いになり、すでにポットへ入れたチップは残り、ハンドが決着したところで席が消えます。着席者が 1 人だけの卓には次のハンドが配られません
- 不正なアクションには `{"type":"error","code":"..."}` が返り、状態は変わりません
- 状態が変わるたび、各クライアントへ自分用に絞ったスナップショットが届きます。プレイヤーに他人の手札が届くことはありません。盤面（コミュニティカード）は卓で全員が読める公開情報なので、プレイヤーの state にも**開いた分だけ**が載り、ディーラーの `dealer_state` も同じく開いた分だけを運びます（開かれていないカードは誰にも届きません）
- state は画面がそのまま描くのに要るものを運びます。`smallBlind`・`bigBlind` はルームの設定、`seats` は席数、`hasDealer` はこの部屋にディーラーがいるかどうか、`dealer` はその接続が手で動かせる手が入り（無ければ `null`）— ルームのディーラー、ディーラーがいないルームで最初のハンドを配れる着席者、そして役で勝負した手を勝ち取った席（同点ならボタンに一番近い席）です、`minBet` はこのラウンドで出せる最小の合計額、`handName` はショーダウンでの自分の役、`delta` はそのハンドで自分のスタックがどう動いたか、`away` は自分が離席中かどうか、`waitingForBigBlind` は復席してビッグブラインドを待っているかどうか、`canAway` はいま離席できるかどうか、`moveTo` は保留中の移動先（なければ `null`）、`nextDeal` はルームが自分で次のハンドを配るときの待ち時間の両端（`since` は測り始めた変化の時刻、`at` は配る時刻。人が配るなら `null`）です。`dealer_state` はそれに加えて `hand`・`awaitingReveal`（開くのを待っている）・`canDeal`（配れる人数がそろっている）・`wentToShowdown`（そのハンドが役で勝負して終わったか）・各席の `stack`/`bet`/`totalBet` を運びます

```js
// ブラウザのコンソールで（token は /api/auth/*/verify が返したもの）
const ws = new WebSocket(`ws://localhost:5173/api/rooms/demo/ws?token=${token}`)
ws.onmessage = (e) => console.log(e.data)
// {"type":"state","state":{"roomId":"demo","phase":"waiting","seat":null,"holeCards":[],...}}
ws.onopen = () => ws.send(JSON.stringify({ type: 'join', seat: 0 }))
```

Worker は検証に通ったリクエストへ `X-User-Id` ヘッダを付けてから `Room` に渡します。クライアントが同じ名前で送ってきたヘッダは捨てます。`Room` はそのヘッダだけを本人とみなすので、切断して戻ってきたプレイヤーは同じ席・同じ手札に戻ります。

画面側は `src/room.ts` がこの socket を張ります。切断は 500ms から倍々で 8 秒頭打ちの間隔で繋ぎ直し、繋がったら `join` を送り直します（state は毎回まるごと来るので、取りこぼしの再生はしません）。

ブラインド・アンティ・席数は `POST /api/rooms` で決まり、以後そのルームの state が `smallBlind`・`bigBlind`・`ante` として運びます（API を通さずに開いたルームは既定の 10/20・アンティなし・10 席で始まります）。アプリが作るルームは 2/5・ビッグブラインドのアンティ 5・10 席です（`src/App.tsx`）。アンティはビッグブラインドがブラインドの前に払うポットの金で、コールすべき額ではありません（`game/engine.ts`）。`POST /api/rooms` で作ったルームは作った人がディーラーです。ルームの最初のハンドはどちらのモードでも自動では始まらず、ディーラーありならボード（席に着いたディーラーの画面でも）の「配る」、ディーラーなしなら着席しているプレイヤーの「配る」で始まります。そのあとは、フォールドで終わった手はルームが 2 人以上そろってから最後の変化が 5 秒続くと自分で配り、役で勝負した手は人が配ります — ディーラーがいないルームでは勝った席（同点ならボタンに一番近い席）、ディーラーありのルームではその席かディーラーです。リザルト画面のバーは、ルームが自分で配るあいだだけ、ルームが配る時刻に合わせて伸びます。

ルームはアラームで自分を片づけます。最後の接続が切れてから 15 分たったルーム（切断しただけの席は再接続のために残るので、socket の有無で判断します）、または誰も何もしないまま 6 時間たったルームは、ハンドの途中でもお開きにしてストレージを消します。ディーラーが `close` したとき、退室で誰もいなくなったときも同じです。お開きになったルームのコードは使いません。

### 開発用ギャラリー

`npm run dev` のあと `/dev/?s=05` を開くと、固定のデータで 1 画面ずつ出せます。使えるのは `01`・`01m`・`03`〜`09e`・`11`・`12`〜`12f`・`dealer`・`dealer-wait`・`dealer-reveal` で、`01m` はログイン後のトップ、`12` は成績（ハンドあり）、`12i` は i で開くシート、`12e` はその 0 ハンドの表示、`12f` は成績の読み込みに失敗した表示、`11` は対局後のアカウント誘導、`04a` は席を選ぶ画面、`04b` はBB待ちの着席待ち、`05` は対局画面（`06` は自分の番、`06n` はコール額 0 でチェックできる状態、`05a` は離席中の表示、`05f` はフォールドしたあと、`05m` は席の移動のシート、`05p` は移動を保留している対局画面、`05k` は離席を押せる対局画面）、`07` は手札をめくったところ（`07s` はリバーでストレートフラッシュ）、`08` はレイズシート、`09a` は離席したままハンドが終わったショーダウン、`09c` はショーダウンの退出確認中、`09d` はディーラー付きの部屋のショーダウン（次のハンドを待つバーが出ない）です。`04c`・`04w` は退出の確認中（`04w` はゲストが対局中に出るときの一文つき）、`04d`・`05r`・`09e` はディーラーのアカウントが席に着いている画面（着席待ちの「配る」、場を開くの待ち、ショーダウンの「次のハンドを配る」）、`04e` はディーラーのいないルームの着席待ちで最初のハンドの「配る」が出ている画面、`dealer`・`dealer-wait`・`dealer-reveal` はディーラー画面の 3 状態（配ったあと、参加コードを出しているところ、場を開くの待ち）で、こちらは窓を横向きにすると出ます。開発ビルドにだけ入り、`vite build` の成果物には入りません。デザインのモックと同じセーフエリア（上 59px / 下 34px）を当ててあるので、スクリーンショットの比較に使えます。

### オフライン

`public/sw.js` はアプリのシェルだけをキャッシュします。`/api/*` と WebSocket は素通しで、オフラインのあいだは繋がりません（対局はサーバーが持つ状態なので、繋ぎ直すまで動きません）。`public/manifest.webmanifest` でホーム画面に追加できます。

ホーム画面への追加は `src/install.ts` が受け持ちます。Chrome の `beforeinstallprompt` をモジュールの読み込み時に捕まえておき、トップ画面を開いたところで下端のバーとして出します（インストール済みなら出しません）。閉じるボタンは置いておらず、インストールするまで出続けます。iOS にはこのイベントがないので、バーの「追加」から共有シートの手順を出します。どちらも `src/ui/Install.tsx` で、トップ画面以外には置いていません。

## デプロイ

main にマージされるたびに、Cloudflare の構成ごと自動で公開されます。人が設定するのは GitHub のシークレット 3 つだけです（Cloudflare の API トークンとアカウント ID、パスキーの署名鍵）。手順の全文は [`docs/deploy.md`](docs/deploy.md) にあります。

- `CLOUDFLARE_API_TOKEN`（リポジトリのシークレット）— Workers と D1 を触れるトークン。Cloudflare の「Edit Cloudflare Workers」テンプレートに `D1` の `Edit` を足して作ります
- `CLOUDFLARE_ACCOUNT_ID`（リポジトリのシークレット）— 配備先のアカウント ID。設定すると provision も wrangler もアカウント発見をせず、この ID を使います
- `AUTH_SECRET`（リポジトリのシークレット）— `openssl rand -hex 32` の実行結果。パスキー認証のトークンに署名する鍵です

`npm run deploy` が 1 コマンドで次の順に進みます（CI でも手元でも同じです）。

1. `npm run build`
2. `node scripts/provision.mjs` — D1 の用意とマイグレーションの適用
3. `wrangler deploy`

手順 2 が [`scripts/provision.mjs`](scripts/provision.mjs) です。`CLOUDFLARE_ACCOUNT_ID` をアカウントとして使い（無ければトークンから読み）、`palm-poker` の D1 データベースを探して（無ければ作り）、その id をビルド済みの `dist/palm_poker/wrangler.json` に書き込みます。`wrangler deploy` はこのファイルを読むので、`wrangler.jsonc` は `00000000-...` の仮の値のままです。ローカル開発もこのままで動きます。

`AUTH_SECRET` は `wrangler deploy` では設定されません。CI はデプロイの後に `wrangler secret put` で Worker のシークレットとして入れます（`config.yaml` の `deploy.on_merge`）。手元で試すときは `npx wrangler login` のあと `npm run deploy` です。

---

以下は、このリポジトリの開発基盤である atomaton の説明です。触らなくても開発はできます。

## atomaton（開発基盤）

atomaton（GitHub Actions で動くエージェント配布物）を導入済みのテンプレートリポジトリです。「Use this template」からリポジトリを作ると、atomaton が入った状態で始められます。

- 導入バージョン: v0.36.3

### 作った後にやること

1. **シークレットを設定する**（Settings → Secrets and variables → Actions）
   - `ORCAROUTER_API_KEY` — エージェントの実行に必須
   - `ATOMATON_UPDATE_TOKEN` — 新リリースを自動で取り込む場合に必要（Contents / Pull requests の読み書き＋Workflows の書き込み権限を持つ PAT）
2. **リポジトリ設定を合わせる**（テンプレートからは引き継がれません）
   - Pull Requests: マージ方法は Merge commit のみ、Automatically delete head branches を有効化
   - Actions → Workflow permissions: Read and write permissions ＋ Allow GitHub Actions to create and approve pull requests を有効化
   - Actions → Actions policies: Enforcement を Active にして新しいポリシーを作る
     - GitHub は 2026-12-02 から、public リポジトリで `pull_request_target` を既定でブロックします。設定しないと PR の入口ワークフローが起動しません
     - 許可するイベント: `pull_request_target` のみ
     - 対象ワークフロー: `.github/workflows/atomaton-pr-entry.yml` と `.github/workflows/atomaton-pr-closed.yml` の 2 ファイル。**全ワークフローへの許可にはしない**
   - Rules → Rulesets → New ruleset → Import a ruleset で、同梱の `.github/atomaton/rulesets/main.json` を取り込む
3. **エージェントに初期設定を頼む**
   - 新しい Issue を作り、本文の先頭行に単独で `/atomaton` と書き、続けて「このプロジェクトに合わせて `environment.setup_commands` を設定して」など、やってほしいことを書く。エージェントが config を整えます

### LLM プロバイダーについて

プロバイダーは OrcaRouter に限定されません。エージェント定義（`.github/atomaton/agent-definitions/`）の `provider` を変更し、そのプロバイダー用の名前でシークレットを設定すれば、対応している他のプロバイダーも利用できます。

### 使い方

- エージェントへの依頼は Issue / コメントの先頭行に単独で `/atomaton` と書くのが合図です
- atomaton の新リリースは毎日自動で検知され、通知 Issue が立ちます（シークレット未設定でも検知は動きます）
