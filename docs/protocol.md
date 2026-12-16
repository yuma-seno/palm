# WebSocket プロトコルと状態

対象読者: クライアントや連携を書く開発者。この文書は次のコードと照合して書いている（食い違ったらコードが正）。

| 内容 | 出典 |
|---|---|
| HTTP ルーティング、レート制限 | `worker/index.ts`、`wrangler.jsonc` |
| ルーム作成と設定の検証 | `worker/rooms.ts` |
| 認証・ゲスト・トークン | `worker/auth/routes.ts`、`worker/auth/token.ts`、`worker/auth/identity.ts` |
| ソケット接続、メッセージ処理、タイマー | `worker/room.ts` |
| ルール、状態、スナップショット | `game/engine.ts`、`game/view.test.ts`（スナップショットの保証） |
| クライアント側の型・再接続 | `src/room.ts`、`src/api.ts` |

仕組み全体の見取り図は [architecture.md](./architecture.md)、遊び方は [play.md](./play.md)。

## 全体像

- 1 つのルームは 1 つの Durable Object（`Room`）で、状態の持ち主はそれだけ。コードは 4 文字（`/r/<code>` が QR の中身）。
- クライアントは Worker の HTTP で認証・ルーム作成を済ませ、`/api/rooms/<code>/ws` に WebSocket を張る。以降のやり取りは JSON テキスト 1 通 1 メッセージ（`type` で判別）。
- サーバは変更のたびに接続ごとに**その席から見える範囲だけ**のスナップショットを送る（`state`）。差分ではなく毎回全体。

## HTTP エンドポイント

すべての `/api/` は認証・ルーティングより前に IP 単位のレート制限を通る（後述）。エラーボディは基本 `{ "error": "<コード>" }`（JSON）。

| メソッド・パス | 認証 | 内容 | 主なレスポンス |
|---|---|---|---|
| `POST /api/auth/register/options` | 不要 | パスキー登録の開始。本文 `{ displayName? }`（24 文字以内、省略時は `Player XXXX`） | `{ options, challengeToken }` |
| `POST /api/auth/register/verify` | 不要 | 登録の完了。本文 `{ response, challengeToken }`。ここで初めて `users` と `passkey_credentials` に書く | `{ token, user: { id, displayName } }` |
| `POST /api/auth/login/options` | 不要 | パスキーでのサインイン開始（discoverable なので名乗り不要） | `{ options, challengeToken }` |
| `POST /api/auth/login/verify` | 不要 | サインイン完了。本文 `{ response, challengeToken }` | `{ token, user }` |
| `POST /api/guest` | 不要 | アカウントなしのトークンを発行。何も保存しない | `{ token, expiresAt }`（`expiresAt` は `Date.now()` 形式のミリ秒） |
| `GET /api/stats` | 必要 | 呼び出したアカウント自身の統計 | `PlayerStats`（`game/stats.ts`）。トークン無効なら 401 |
| `POST /api/rooms` | 必要（ゲスト不可） | ルーム作成。本文は下記の設定 | 201 `{ code, smallBlind, bigBlind, seats }` |
| `GET /api/rooms/<code>/ws` | 必要 | WebSocket アップグレード | 101 |

`/api/auth/` 配下で上記以外のパス・メソッドは 404 `{ "error": "not_found" }`。それ以外の未知のパスは 404 `Not found`。

認証系のエラー（`worker/auth/routes.ts`）:

- 400 `{ error: "<説明文>" }` — 本文が JSON でない、`challengeToken`/`response` がない、`challengeToken` が不正または期限切れ、`displayName` が 24 文字超、検証失敗（`registration could not be verified` / `authentication could not be verified`）。
- 409 `passkey_already_registered`。

### トークン

- 形式: `base64url(claims).base64url(署名)`。署名は `AUTH_SECRET`（Worker シークレット）。
- セッショントークンの有効期間は 30 日、登録・ログインの `challengeToken` は 5 分（`worker/auth/token.ts`）。
- ゲストのユーザ ID は `guest:<uuid>`。ルームから見れば普通のプレイヤーで、座席への復帰もできる。ただし **ルーム作成は 403**、統計は記録されない（`/api/stats` に行はない）。
- `Authorization: Bearer <token>` か、クエリ `?token=<token>`。ブラウザの `WebSocket` はヘッダを付けられないので、ソケットはクエリを使う（`worker/index.ts`、`src/useRoom.ts`）。Bearer が優先。
- Worker は検証済みの ID を `X-User-Id` ヘッダでルームに渡す。クライアントが同名ヘッダを付けても消され、ルームはこのヘッダだけを信用する。

### ルーム作成 `POST /api/rooms`

本文（空でもよい。空本文は `{}` として既定値を使う）:

| フィールド | 型・範囲 | 既定 |
|---|---|---|
| `smallBlind` | 正の整数 | 10 |
| `bigBlind` | 正の整数、`smallBlind` 以上 | 20 |
| `seats` | 整数 2〜10 | 10 |
| `ante` | 0、または正の整数 | 0 |
| `mode` | `"dealer"` \| `"dealerless"` | `"dealer"` |

出典: `worker/rooms.ts`（検証）、`game/engine.ts`（`MIN_PLAYERS`=2、`MAX_SEATS`=10、`DEFAULT_SMALL_BLIND`=10、`DEFAULT_BIG_BLIND`=20）。

- 開始スタックは設定できず、全員一律 `DEFAULT_STACK` = 800（`game/engine.ts`）。
- 検証に失敗すると 400 `invalid_settings`。
- ルームコードは 31 文字の字種 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（`0/O`、`1/I/L` を除外）から 4 文字を乱数生成。衝突したら最大 8 回やり直し、すべて衝突なら 503 `no_room_code`、ルームの初期化が衝突以外で失敗したら 502 `room_not_created`。
- 作成者のアカウントが `dealer`（親）になる。`mode: "dealerless"` では `dealer` は保持されず（null）、ルームは自分で配って自分でストリートを開く。

### レート制限

- HTTP: `/api/` 全体で IP（`CF-Connecting-IP`）ごとに 60 秒あたり 10 リクエスト（`wrangler.jsonc` の `RATE_LIMITER`: `limit: 10, period: 60`）。超過は 429 `Too many requests`、`Retry-After: 60`。`CF-Connecting-IP` がないリクエストは数えない。
- WebSocket: 1 接続あたり 1 秒間に 20 メッセージ（`MESSAGE_LIMIT`、`MESSAGE_WINDOW_MS`、`worker/room.ts`）。超過分は**エラーも返さず捨てる**（読み取りも解析もしない）。

## WebSocket の接続手順

1. `GET /api/rooms/<code>/ws?token=<token>[&view=dealer]` に `Upgrade: websocket` を付けて接続する。
2. Worker が検証し、通ったものだけをルームに渡す。拒否:
   - 401 `Unauthorized` — トークンなし・不正・期限切れ。
   - 404 — パスがルート形式でない（例: 不正なパーセントエンコード）。
3. ルームが追加で拒否:
   - 426 `Expected a WebSocket upgrade` — アップグレードなし。
   - 404 `room_not_found` — 誰も作っていないコード（`/init` 以外ではルームは作られない）。
   - 429 `too_many_connections` — 同時接続が `MAX_SOCKETS`（= `MAX_SEATS + 2` = 12）以上。席数ぶん + ディーラー盤 + 再接続の重なり 1 本ぶん。
   - 閉じ済みのルームは 101 で開き、`{ "type": "room_closed" }` を 1 通送ってから 1000 で閉じる（同じコードに新しい部屋は作らない）。
4. 接続が受理されると、サーバは**接続直後に初期スナップショットを 1 通**送る。
   - 通常接続 → `state`（席を保持していればその席のもの、なければ席なしの観戦用）。
   - `view=dealer` かつトークンがそのルームのディーラーのアカウント → `dealer_state`（ボード）。ディーラー以外が `view=dealer` を付けても普通のプレイヤー接続として扱う。
5. 席の復帰: 席は**アカウントに紐づく**。ソケットが切れても席は保持され、同じアカウントで再接続すると接続直後から同じ席として扱われる。クライアントは切断後 500ms, 1s, 2s, 4s, 以後 8 秒間隔で再接続し（`src/room.ts` の `backoff`）、開通するたびに保持席の `join` を送り直して最新の `state` を受け取る。
6. 最後のソケットが閉じると「空き時計」が始まる（後述）。誰かが再接続すれば止まる。

ディーラー盤は座席を持たない。同じアカウントが盤とプレイヤー画面を同時に開くことがあり、レート制限・座席は接続ごとに別扱い。

## クライアント → サーバ

すべて `{ "type": "<種別>", ... }`。席は 0 始まりで `0 ≤ seat < seats`。

| `type` | 追加フィールド | 意味 | 条件・備考 |
|---|---|---|---|
| `join` | `seat: number` | 空席に着席。すでにその席を持っていれば最新の `state` を再送 | 着席すると開始スタックを受け取る。自分が別席を保持していたり、他人が占有・ソケット保持している席は `seat_taken` |
| `move` | `seat: number \| null` | 別の席へ移動を希望。`null` は保留中の希望の取り下げ | 着席済みのみ。手札がない（`waiting`/`showdown`）なら即時、ハンド中は次のディールまで保留 |
| `action` | `action`, `amount?` | ベッティング。`action` は `check`/`call`/`bet`/`fold`/`allin` | `bet` は `amount` が必須で、**「このラウンドで場に出す合計額」**（レイズも `bet`。`raise` はない） |
| `away` | `away: boolean` | 離席／復帰 | ハンドを持っている間（降りておらず all-in でもない）は離席不可 |
| `revive` | なし | チップが 0 になった席のバイイン（スタックを 800 に戻す） | 席にチップが残っていれば不可 |
| `dealer` | `action: "deal" \| "reveal" \| "close"` | ディール／ストリートを開く／部屋を閉じる | 権限は下記 |
| `showdown` | `action: "open" \| "muck"` | ショーダウンで手札を開く／伏せて捨てる | 開始から 1 秒後（`openAt`）以降のみ |
| `leave` | なし | 席を完全に手放す | 席なしなら何も起きない（エラーなし）。ハンド中は降り扱いで、座席はポットが払われるまで残る |

`dealer` の権限:

- `deal`: ルームのディーラーのアカウント、またはその「次の手を配る席」。具体的には、ディーラーなし部屋（dealerless）の最初のハンドは**どの席でも**、ショーダウンが決着した手の次の 1 手は**勝った席**（`nextHandSeat`）が配れる。ディーラーありの部屋の最初のハンドは盤（ディーラー）のみ。
- `reveal`: ディーラーのアカウントのみ。次ストリートが待機中（`awaitingReveal`）のときだけ。ルーム自身も 2 秒後に開くので、これは前倒し。
- `close`: ディーラーのアカウント、またはディーラーなし部屋の待機画面（`waitingForSeat`）を見ている席。

`amount` の意味: `bet` の最小は `currentBet + lastRaise`（`ClientState.minBet`、スタックで頭打ち）。`allin` は残りスタックすべてで `amount` 不要。

## サーバ → クライアント

| `type` | フィールド | 宛先・タイミング |
|---|---|---|
| `state` | `state: ClientState` | 接続直後と、状態が変わるたびに**全接続**へ（接続ごとに席に合わせて作る）。盤の接続には送らない |
| `dealer_state` | `state: DealerState` | ディーラー盤の接続のみ。同じタイミング |
| `error` | `code: string` | 要求した接続のみ。拒否理由（下記） |
| `move` | `status: "applied" \| "pending"`, `from`, `to` | 席移動を要求した本人の全接続への回答 |
| `move_applied` | `from`, `to` | 席が実際に替わったとき、全接続へ（即時の移動、またはディール時の確定） |
| `move_cancelled` | `from`, `to`, `code: "seat_taken"` | ディール時に希望の席が他人に取られていて移動が破棄されたとき、本人のみ |
| `room_closed` | なし | 部屋が閉じたとき全接続へ。直後にサーバが 1000 で切る |

`src/room.ts` の `ServerMessage` は `state`/`dealer_state`/`move_cancelled`/`room_closed`/`error` だけを解釈し、`move` と `move_applied` は無視する（席の変化は次の `state` に出る）。

## スナップショット（席ごとに見える範囲）

### 守られている性質（`game/view.test.ts`）

- **他人のホールカードはどの宛先にも送らない。** 送られるのは自分の `holeCards` だけ。ディーラー盤にもホールカードはない。
- 他席について見えるのは、場の公開情報（座席の埋まり `taken`、ボード、ポット、現在のベット額、`toAct`）と、ショーダウンで開いた/伏せた席（`showdown.opened`/`mucked`）。
- 結果（`handCategory`・`won`・`delta`・スタックの更新）は、全員が開き終えて結果が読まれる（`showdown.revealed` が真になる）まで**伏せられる**。それまでスタックはハンド開始時の値、`delta`/`won` は 0。
- 伏せて捨てた席の役名（`handCategory`）は誰にも送らない。
- ディーラーが誰かは `hasDealer: boolean` でしか伝えない。

### `ClientState`（`state` の中身）

出典: `game/engine.ts` の `ClientState` と `viewFor`。「待機」は `waitingForSeat`（ハンドが無い間、または自分が配られなかった決着済みの手）。待機中は手に関する値が空の卓の値になる。

| フィールド | 型 | 内容 |
|---|---|---|
| `roomId` | string | ルームコード |
| `phase` | `waiting`/`preflop`/`flop`/`turn`/`river`/`showdown` | 画面が描かれるフェーズ。待機中の席には `waiting` |
| `seat` | number \| null | 自分の席。着席していなければ null |
| `hand` | number | これまでに配ったハンド数（最初は 0） |
| `seats` | number | 席数 |
| `taken` | boolean[] | 席ごとの占有 |
| `hasDealer` | boolean | ディーラーあり部屋か |
| `dealer` | `{ canDeal: boolean }` \| null | この席が配る権限を持つとき（ディーラーなし部屋の最初の手、勝者席の次の手）のみ非 null。`canDeal` が偽でも、配れる相手がいないときの押下は待機へ戻る操作になる |
| `holeCards` | Card[] | 自分の手札 |
| `community` | Card[] | 開かれたボード |
| `stack` | number | 自分のスタック |
| `bet` | number | このラウンドで出した額 |
| `pot` | number | 場のチップ（アンテ + ベッティングが閉じたストリート分。目の前のベットは含まない） |
| `currentBet` | number | 合わせる額 |
| `isTurn` / `toAct` | boolean / number \| null | 自分の手番か／誰の手番か |
| `callAmount` | number | コールに必要な額（スタックで頭打ち） |
| `minBet` | number | 最小の `bet`（出す合計額） |
| `smallBlind`/`bigBlind`/`ante` | number | ブラインド設定 |
| `post` | `button`/`small`/`big` \| null | この手でのバッジ |
| `actionResult` | `{ action, amount }` \| null | 自分の最後のアクション |
| `handCategory` | number \| null | ショーダウンで自分が開いた役のカテゴリ（`game/hand.ts` の番号）。結果が読まれるまで null |
| `wentToShowdown` | boolean | 手札の比較で決着したか（降りでの決着なら偽） |
| `delta` | number | この手でのスタック変化（符号付き） |
| `won` | number | この手でポットから得た額（配られていない席は 0） |
| `away` / `canAway` | boolean | 離席中か／今離席できるか |
| `waitingForBigBlind` | boolean | 復帰・バイイン後、BB が来るまで配られない |
| `busted` | boolean | チップが尽きて、バイインか離席かの選択待ち |
| `moveTo` | number \| null | 保留中の席移動の希望 |
| `nextDeal` | `{ since, at }` \| null | ルームが自動で次を配るまでの待ち（壁時計 ms）。勝者席が配る場合など、アラームがないときは null |
| `showdown` | `ShowdownView` \| null | オープンシーケンス（下記）。決着が降りでの場合は null |

`ShowdownView`: `since`（最後のアクション）、`openAt`（開くボタンが出る時刻）、`resultSince`、`resultAt`（結果が読まれる時刻。誰かが未決定の間は null）、`opened[]`/`mucked[]`（席ごとの真偽）、`canOpen`、`canMuck`（開かれた手に負けているときのみ真）、`first`（最初に見せるよう促される席。ヒントであって規則ではない）、`revealed`。

### `DealerState`（`dealer_state` の中身）

盤は座席を持たず、卓全体を公開情報だけで見る。

| フィールド | 内容 |
|---|---|
| `roomId`, `phase`, `seats`, `hand`, `button` | 基本情報。`phase` はゲームのフェーズそのまま |
| `community`, `used` | 開かれたボード、勝ち役を作ったボードのインデックス（結果が読まれるまで空） |
| `awaitingReveal` | 次ストリートが開かれるのを待っている |
| `currentBet`, `lastRaise`, `settledPot`, `pots`, `smallBlind`, `bigBlind` | ポット `pots[].winners` は結果が読まれるまで空 |
| `canDeal` | 今配れるか（開示待ちの間は偽） |
| `wentToShowdown` | 比較で決着したか |
| `players[]` | 席ごとの `seat`, `stack`, `bet`, `totalBet`, `inHand`, `folded`, `allIn`, `result`, `handCategory` |

## ハンドの状態遷移

```mermaid
stateDiagram-v2
    [*] --> waiting: ルーム作成
    waiting --> preflop: deal（最初の手）
    preflop --> flop: ベッティング終了 → ストリートを開く
    flop --> turn: 同上
    turn --> river: 同上
    preflop --> showdown: 1 人を残して全員降り
    flop --> showdown: 1 人を残して全員降り
    turn --> showdown: 1 人を残して全員降り
    river --> showdown: ベッティング終了／1 人を残して全員降り
    showdown --> preflop: 次の手を配る
    showdown --> waiting: 配る相手がいない（clearHand）
```

補足（`game/engine.ts`、`worker/room.ts`）:

- `waiting`: 部屋が人を待っている。最初の手は人が配る（ディーラーあり: 盤の `deal`、なし: どの席でも）。一度でも手を配った後の `waiting` では、2 人以上いればルームが自動で配る。配れる人数の条件は、チップがあり離席していない席が 2 つ以上（`canDeal`）。
- `preflop`〜`river`: ベッティング。ラウンドが閉じると `awaitingReveal` になり、次のカードが開く。ディーラーあり部屋では**ルームが 2 秒後に開く**（盤の `reveal` で前倒しも可）。ディーラーなし部屋では待たずに開く。
- 全員が all-in（または 1 人だけ残ってコール済み）になると、ベッティングなしでストリートが順に開き（ディーラーあり部屋では 1 ストリートごとに 2 秒）、river で `showdown` に入る。1 人を残して全員降りた場合は、その時点のフェーズから直接 `showdown` に入り、ボードは配り足さず、`showdown`（オープンシーケンス）は null。
- `showdown`: ポットは**フェーズに入った時点で払い済み**。画面上の「開く」「伏せる」シーケンス（`showdown.revealed = false`）の後に結果が読まれる（`revealed = true`）。詳細は次節。
- `showdown → preflop`: 勝った席が `deal`、またはルームの自動ディール（降りでの決着、または勝者が全員席にいない場合）。`showdown → waiting`: 配れる人数がなく、誰も押すべき結果が残っていないとき（`waitsForPeople`）。

### ショーダウンのシーケンスとタイミング

1. 手が決着した時刻（`showdownAt`）から `SHOWDOWN_OPEN_MS` = 1 秒後に「開く」が出る（`openAt`）。それ以前の `showdown` は `nothing_to_open`。
2. all-in の席は決定がなく、ルームが 1 秒後に自動で開く。それ以外の席が `showdown: open|muck` を送る。`muck` は、すでに開かれた手に負けている手だけ可（`cannot_muck`）。
3. 全員が決めたら、最後が `open` なら `SHOWDOWN_RESULT_MS` = 3 秒待って結果を読む。最後が `muck` や離席・all-in の自動開示なら即時。
4. 結果が読まれる（`revealed`）と `handCategory`/`won`/`delta`/スタックが解禁される。

## タイミング

| 項目 | 値 | 出典 |
|---|---|---|
| 次ハンドの自動ディール待ち | 5 秒（最後の変更から） | `DEAL_DELAY_MS`、`worker/room.ts` |
| ストリートを開くまで（ディーラーあり） | 2 秒（最後の変更から） | `REVEAL_DELAY_MS`、`worker/room.ts` |
| ショーダウンで「開く」が出るまで | 1 秒 | `SHOWDOWN_OPEN_MS`、`worker/room.ts` |
| 手を開いてから結果を読むまで | 3 秒 | `SHOWDOWN_RESULT_MS`、`worker/room.ts` |
| 全員切断後に部屋を閉じるまで（空き時計） | 15 分（最後のソケットが閉じてから） | `EMPTY_TTL_MS`、`worker/room.ts` |
| 何も起きない部屋を閉じるまで | 6 時間（最後の変更から） | `ROOM_TTL_MS`、`worker/room.ts` |
| 同時接続の上限 | 12 | `MAX_SOCKETS`、`worker/room.ts` |
| メッセージ上限 | 20 通 / 秒 / 接続 | `MESSAGE_LIMIT`、`worker/room.ts` |
| HTTP レート制限 | 10 リクエスト / 60 秒 / IP | `wrangler.jsonc` |
| 再接続の間隔 | 500ms, 1s, 2s, 4s, 以後 8s | `backoff`、`src/room.ts` |
| セッション／チャレンジの有効期間 | 30 日／5 分 | `worker/auth/token.ts` |

タイマーはすべてルームの Durable Object のアラーム（`alarm()`）で動く。切断は離席でも退席でもなく、席はそのまま保持される。席を手放すのは `leave`、ディーラーの `close`、またはルームの閉鎖だけ。

部屋の閉鎖（`closeRoom`）: 全接続に `room_closed` を送って 1000 で切り、ゲームを消し、コードを「閉鎖済み」として残す（同じコードで新しい部屋は作れない）。閉鎖の契機は、`dealer: close`、空き時計の満了、アイドル TTL の満了、ディーラーなし部屋で最後の席が `leave` したとき。

## 座席規則

- 席は 0 始まりで `seats` 個（2〜10）。1 接続は同時に 1 席まで（保持中に別席へ `join` すると `seat_taken`）。ソケットの切断で席は失われない。
- 空席に `join` すると開始スタック（800）を受け取る。ハンド中に座った席は次のハンドから配られる。
- 離席（`away`）した席は保持され、その間のハンドは席抜きで配られる。復帰すると BB が回ってくるまで配られない（`waitingForBigBlind`）。
- 席移動（`move`）: 空席のみが対象。`waiting`/`showdown`（結果が読まれた後）なら即時。ハンド中は保留（`moveTo`）で、次のディールで実行される。同じ席を複数人が希望した場合は誰も移動できず、取り下げ扱いになる（希望した本人のみに `move_cancelled` が届く）。ショーダウンのシーケンス中は `wrong_phase`。
- `leave`: ハンド外なら即時に席が空く。ハンド中なら降り扱いで、ポットが払われるまで席が残る（その間は他人が座れない）。
- バイイン（`revive`）: チップ 0 かつハンドに関わっていない席のみ。スタックが 800 に戻り、BB を待つ。
- ボタンと BB: 最初のハンドは最も若い席がボタン、以後は有効な席を 1 つずつ進む。2 人のときはボタンが SB を兼ね、プリフロップで先に動く。アンテは BB の席が BB の前に払う（`ante > 0` のとき）。

## ブラインド設定

ルーム作成時（`POST /api/rooms`）の `smallBlind`/`bigBlind`/`ante`/`seats`/`mode`（上記の表）で決まり、作成後は変更できない。値は全員の `state`（`smallBlind`/`bigBlind`/`ante`）で配られる。ベットの最小刻みはブラインドではなく `minBet`（`currentBet + lastRaise`）から読む。

## エラーと拒否

### WebSocket の `error`

`{ "type": "error", "code": "<コード>" }` は要求した接続にだけ返る。拒否はゲームの状態を変えない。

| コード | 主な発生元 |
|---|---|
| `invalid_message` | JSON でない／オブジェクトでない／未知の `type`／必須フィールドの型違い（`away`、`dealer`、`showdown`）／ルームが既に無い |
| `not_dealer` | `dealer` を権限のない接続が送った |
| `seat_out_of_range` | `join`/`move` の席が範囲外・数値でない |
| `seat_taken` | 席が占有・保持済み、または既に別席を保持している |
| `not_seated` | 着席が必要な要求を着席せずに送った |
| `invalid_action` | `action` の種別が未知 |
| `invalid_amount` | `bet` で金額がない・整数でない・最小未満、または残りスタック 0 の `allin` |
| `not_enough_chips` | `bet` の額がスタックを超える |
| `wrong_phase` | ベッティング外の `action`、ショーダウン中の `move`、配れないときの `deal` |
| `not_your_turn` | 自分の手番でない |
| `cannot_check` / `nothing_to_call` | チェックできない（コールが必要）／コールするものがない |
| `in_hand` | ハンドを持ったままの `away`、チップが 0 でもまだハンド中（オールインなど）の席への `revive`（チップのある席は `nothing_to_revive`） |
| `nothing_to_revive` | チップのある席への `revive` |
| `nothing_to_reveal` | 開くストリートがないときの `dealer: reveal` |
| `nothing_to_open` | シーケンス外、`openAt` 前、決定済み、all-in 席の `open` |
| `cannot_muck` | 勝っている／引き分けの手、all-in 席、まだ誰も開いていないときの `muck` |

出典: `game/engine.ts` の `ErrorCode` と `worker/room.ts` の `WireCode`。クライアントが不明なコードを受け取っても、スナップショットが真実なので無視してよい。

### HTTP

接続・認証まわりの拒否は、上の各表を参照（401・403・404・409・426・429・502・503）。

## 入室〜着席〜1 ハンドの流れ

```mermaid
sequenceDiagram
    autonumber
    participant D as ディーラー盤
    participant W as Worker
    participant R as Room（Durable Object）
    participant P as プレイヤーの端末

    D->>W: POST /api/rooms（Bearer）
    W->>R: /init（設定 + dealer）
    R-->>W: 201 { code, ... }
    W-->>D: 201 { code, smallBlind, bigBlind, seats }
    D->>W: WS /api/rooms/code/ws?view=dealer&token=…
    W->>R: X-User-Id を付けて転送
    R-->>D: dealer_state
    P->>W: POST /api/guest（または パスキー認証）
    W-->>P: { token }
    P->>W: WS /api/rooms/code/ws?token=…
    R-->>P: state（seat: null）
    P->>R: { type: join, seat: 2 }
    R-->>P: state（seat: 2）
    R-->>D: dealer_state
    D->>R: { type: dealer, action: deal }
    R-->>P: state（preflop、holeCards、isTurn）
    R-->>D: dealer_state
    P->>R: { type: action, action: call }
    R-->>P: state
    R-->>D: dealer_state
    Note over R: ベッティング終了 → 2 秒後にストリートを開く
    R-->>P: state（flop）
    Note over R: … turn / river …
    Note over R: 決着 → showdown。1 秒後に「開く」が出る
    P->>R: { type: showdown, action: open }
    R-->>P: state（showdown.opened）
    Note over R: 3 秒後に結果を読む → state（revealed、won、delta）
    Note over R: 降りでの決着なら 5 秒後に次のハンドを自動で配る
```

図は 1 人のプレイヤーの視点で、ほかの席の `state` は省略している。次のハンドの配り方は、降りでの決着ならルームの自動ディール、手札比較で決着した場合は勝った席の `dealer: deal` になる。
