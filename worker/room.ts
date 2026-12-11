import { DurableObject } from 'cloudflare:workers'
import {
  act,
  canDeal,
  createGame,
  dealerViewFor,
  joinSeat,
  playerAt,
  playerById,
  revealStreet,
  startHand,
  vacateSeat,
  viewFor,
  type ActionType,
  type ClientState,
  type DealerState,
  type ErrorCode,
  type Game,
} from '../game/engine'
import { extractHandPlayers, loggedAction, type LoggedAction } from '../game/stats'
import { authenticatedUserId } from './auth/identity'
import type { Env } from './env'

/** How long a room lives with nothing happening in it, before its storage goes. */
const ROOM_TTL_MS = 6 * 60 * 60 * 1000

/** How long the table waits after the last change before dealing the next hand. */
const DEAL_DELAY_MS = 5_000

const ACTIONS: readonly string[] = ['check', 'call', 'bet', 'fold', 'allin']

const DEALER_ACTIONS: readonly string[] = ['deal', 'reveal']

/** Error codes on the wire: the rules' own, plus the ones only a socket sees. */
type WireCode = ErrorCode | 'invalid_message' | 'not_dealer'

/** Which of the two roles a connection holds: the dealer's board, or a seat. */
type View = 'dealer' | 'player'

/** Per-socket state, written with the Hibernation API so it outlives eviction. */
interface Attachment {
  seat: number | null
  playerId: string
  /**
   * Decided by the connection rather than by the account, because the dealer's
   * account has two of them: the shared link it sits down on, and the board it
   * deals from, which asks for `view=dealer`.
   */
  view: View
}

/** Everything this object owns, under one storage key. */
interface Stored {
  game: Game
  /** Wall clock of the last change: the room's idle TTL is measured from it. */
  lastActivity: number
  /** Every action of the hand in progress, in order, for the statistics. */
  actions: LoggedAction[]
}

/** The settings a room takes when it is created: its blinds, its size and its dealer. */
export interface RoomSettings {
  smallBlind: number
  bigBlind: number
  seats: number
  /** The verified identity that created the room: it deals and opens the board. */
  dealer?: string
}

/**
 * One object per room, and the only authority over that room's state. The rules
 * live in `game/` and know nothing about sockets; this class decides who is
 * asking, keeps the game in SQLite-backed storage and sends each player a
 * snapshot filtered to themselves.
 *
 * A closed socket needs no handler: a seat counts as live while some socket
 * holds it, and a snapshot says nothing about who else is connected.
 */
export class Room extends DurableObject<Env> {
  private room: Stored | null = null

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Hibernation drops everything in memory, so the game is read back before
    // the first message is handled.
    ctx.blockConcurrencyWhile(async () => {
      const stored = (await ctx.storage.get<Stored>('room')) ?? null
      // A room stored before the action log or the dealer existed reads back
      // without one, and `undefined` would read as a dealer being present.
      this.room =
        stored === null
          ? null
          : {
              ...stored,
              actions: stored.actions ?? [],
              game: {
                ...stored.game,
                dealer: stored.game.dealer ?? null,
                awaitingReveal: stored.game.awaitingReveal ?? false,
              },
            }
    })
  }

  async fetch(request: Request): Promise<Response> {
    // The Worker creates a room by handing it its settings before anybody joins;
    // every other request to this object is a socket.
    if (new URL(request.url).pathname === '/init') return this.init(request)

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 })
    }

    // The Worker throws away whatever identity the client claimed and writes the
    // verified one in its place, so this header is the only identity a room
    // trusts. A request that reached a room without one came around the Worker.
    const playerId = authenticatedUserId(request)
    if (playerId === null) return new Response('Unauthorized', { status: 401 })

    const game = await this.openRoom()
    const pair = new WebSocketPair()
    // acceptWebSocket rather than server.accept() is what lets the object
    // hibernate between messages instead of billing for an idle room.
    this.ctx.acceptWebSocket(pair[1])

    // The role belongs to the connection: the shared link is a player's screen
    // even when the account it carries opened the room, and the board asks for
    // its own view. The seat follows the role, not the view — a player who asks
    // for the dealer's view is still a player, and their seat comes back through
    // `playerById` — so the board alone holds none.
    const view: View =
      new URL(request.url).searchParams.get('view') === 'dealer' ? 'dealer' : 'player'
    const attachment: Attachment = { seat: null, playerId, view }
    if (!this.isBoard(attachment)) attachment.seat = playerById(game, playerId)?.seat ?? null
    pair[1].serializeAttachment(attachment)
    if (this.isBoard(attachment)) {
      this.sendDealer(pair[1], dealerViewFor(game))
    } else {
      this.send(pair[1], viewFor(game, attachment.seat))
    }

    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  /**
   * Take the settings the room was created with and make it playable. A room
   * that already exists answers 409 rather than taking new blinds under the
   * players who are sitting in it — which is also how a code collision is found.
   */
  private async init(request: Request): Promise<Response> {
    if (this.room !== null) return Response.json({ error: 'room_exists' }, { status: 409 })
    const settings = (await request.json()) as RoomSettings
    const game = this.newGame(settings)
    this.room = { game, lastActivity: Date.now(), actions: [] }
    await this.persist()
    return Response.json(
      { code: game.roomId, smallBlind: game.smallBlind, bigBlind: game.bigBlind, seats: game.seats },
      { status: 201 },
    )
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const text = typeof message === 'string' ? message : new TextDecoder().decode(message)
    const payload = parseMessage(text)
    const room = this.room
    // A room whose TTL ran out while this socket was still on it has no game
    // to act on until somebody connects again and `openRoom` makes one.
    if (payload === null || room === null) return this.fail(socket, 'invalid_message')

    if (payload.type === 'join') return this.join(room, socket, payload.seat)
    if (payload.type === 'action') return this.take(room, socket, payload.action, payload.amount)
    if (payload.type === 'dealer') return this.dealer(room, socket, payload.action)
    return this.fail(socket, 'invalid_message')
  }

  /** Deal the next hand, or drop a room nobody has used for the whole TTL. */
  async alarm(): Promise<void> {
    const room = this.room
    if (room === null) return

    if (Date.now() >= room.lastActivity + ROOM_TTL_MS) {
      this.room = null
      for (const socket of this.ctx.getWebSockets()) socket.close(1001, 'room expired')
      await this.ctx.storage.deleteAll()
      return
    }

    if (room.game.dealer === null && canDeal(room.game)) {
      room.game = startHand(room.game)
      room.actions = []
      await this.persist()
      // The blinds alone can put everyone all in, which settles the hand before
      // anybody has acted.
      await this.record(room)
      this.broadcast()
      return
    }
    // Nothing to deal: wait for the idle TTL to run out.
    await this.ctx.storage.setAlarm(room.lastActivity + ROOM_TTL_MS)
  }

  /**
   * The game, created on the room's first connection. A room that was never
   * created through the API is still playable, with the default blinds and every
   * seat — a socket is not the place to refuse one.
   */
  private async openRoom(): Promise<Game> {
    if (this.room !== null) return this.room.game
    const game = this.newGame({})
    this.room = { game, lastActivity: Date.now(), actions: [] }
    await this.persist()
    return game
  }

  private newGame(settings: Partial<RoomSettings>): Game {
    return createGame({
      roomId: this.ctx.id.name ?? '',
      seats: settings.seats,
      dealer: settings.dealer,
      smallBlind: settings.smallBlind,
      bigBlind: settings.bigBlind,
    })
  }

  private async join(room: Stored, socket: WebSocket, requested: unknown): Promise<void> {
    if (typeof requested !== 'number') return this.fail(socket, 'seat_out_of_range')

    const attachment = this.attachmentOf(socket)
    if (attachment.seat === requested) {
      // Already there: the client is asking for the snapshot again.
      return this.send(socket, viewFor(room.game, requested))
    }
    if (attachment.seat !== null) return this.fail(socket, 'seat_taken')
    if (this.isLive(requested)) return this.fail(socket, 'seat_taken')

    const occupant = playerAt(room.game, requested)
    // A socket that closed leaves its seat behind. Only the player who holds it
    // may take it back: anyone else asking for that seat would be handed the
    // cards in it, which is the one thing this server must never do.
    const mine = occupant !== null && occupant.playerId === attachment.playerId
    let game = room.game

    if (occupant === null || occupant.stack === 0) {
      // An empty seat, or one whose player busted out, takes a new stack.
      if (occupant !== null) {
        const vacated = vacateSeat(game, requested)
        if (!vacated.ok) return this.fail(socket, vacated.code)
        game = vacated.game
      }
      const joined = joinSeat(game, requested, attachment.playerId)
      if (!joined.ok) return this.fail(socket, joined.code)
      game = joined.game
    } else if (!mine) {
      return this.fail(socket, 'seat_taken')
    }

    room.game = game
    socket.serializeAttachment({ ...attachment, seat: requested } satisfies Attachment)
    await this.persist()
    this.broadcast()
  }

  private async take(
    room: Stored,
    socket: WebSocket,
    action: unknown,
    amount: unknown,
  ): Promise<void> {
    const seat = this.attachmentOf(socket).seat
    if (seat === null) return this.fail(socket, 'not_seated')
    if (!isAction(action)) return this.fail(socket, 'invalid_action')
    if (amount !== undefined && typeof amount !== 'number') return this.fail(socket, 'invalid_amount')

    // The rules decide, not this object: the seat, the phase, the amount and
    // the turn are all checked there, and a refusal leaves the game untouched.
    const before = room.game
    const outcome = act(before, seat, { action, amount })
    if (!outcome.ok) return this.fail(socket, outcome.code)

    room.game = outcome.game
    room.actions.push(loggedAction(before, outcome.game, seat, action))
    await this.persist()
    await this.record(room)
    this.broadcast()
  }

  /**
   * The dealer's two moves: deal a hand, or open the street the betting closed.
   * The socket's identity is checked against the room's own dealer, so a player
   * who asks is refused and the game is left alone.
   */
  private async dealer(room: Stored, socket: WebSocket, action: unknown): Promise<void> {
    if (!this.isDealer(this.attachmentOf(socket).playerId)) {
      return this.fail(socket, 'not_dealer')
    }
    if (typeof action !== 'string' || !DEALER_ACTIONS.includes(action)) {
      return this.fail(socket, 'invalid_message')
    }

    if (action === 'deal') {
      if (!canDeal(room.game)) return this.fail(socket, 'wrong_phase')
      room.game = startHand(room.game)
      room.actions = []
    } else {
      const outcome = revealStreet(room.game)
      if (!outcome.ok) return this.fail(socket, outcome.code)
      room.game = outcome.game
    }

    await this.persist()
    // Opened on the river, the hand settles without another player acting, so
    // the statistics are written here and not only from `take`.
    await this.record(room)
    this.broadcast()
  }

  private async persist(): Promise<void> {
    const room = this.room
    if (room === null) return
    room.lastActivity = Date.now()
    await this.ctx.storage.put('room', room)

    const idleAt = room.lastActivity + ROOM_TTL_MS
    // A room with a dealer deals when it is told to: what is left to wait for is
    // the idle TTL that drops the room.
    const dealAt =
      room.game.dealer === null && canDeal(room.game)
        ? room.lastActivity + DEAL_DELAY_MS
        : Number.POSITIVE_INFINITY
    await this.ctx.storage.setAlarm(Math.min(idleAt, dealAt))
  }

  /**
   * Write the hand to D1 once it has settled, and do nothing while it is running.
   * A hand that is live stays the room's own business; D1 is the record a player's
   * statistics are counted from, one row per player who was dealt in with an
   * account.
   */
  private async record(room: Stored): Promise<void> {
    if (room.game.phase !== 'showdown') return
    const rows = extractHandPlayers(room.game, room.actions, Date.now())
    if (rows.length === 0) return

    const insert = this.env.DB.prepare(
      `INSERT INTO hand_players (
         room_id, hand_no, played_at, user_id, seat, position, vpip, pfr, three_bet,
         three_bet_opportunity, steal_attempt, steal_opportunity, saw_flop, folded_on,
         last_street, went_showdown, won_showdown, won_hand, chips_won, actions, blinds
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    try {
      await this.env.DB.batch(
        rows.map((row) =>
          insert.bind(
            row.roomId,
            row.handNo,
            row.playedAt,
            row.userId,
            row.seat,
            row.position,
            Number(row.vpip),
            Number(row.pfr),
            Number(row.threeBet),
            Number(row.threeBetOpportunity),
            Number(row.stealAttempt),
            Number(row.stealOpportunity),
            Number(row.sawFlop),
            row.foldedOn,
            row.lastStreet,
            Number(row.wentShowdown),
            Number(row.wonShowdown),
            Number(row.wonHand),
            row.chipsWon,
            JSON.stringify(row.actions),
            row.blinds,
          ),
        ),
      )
    } catch (error) {
      // The players are waiting for the showdown screen over a hand that is already
      // settled and stored. A statistics row is a record of the hand, so losing one
      // is worth an error in the log — but not the hand itself.
      console.error('hand_players write failed', error)
    }
  }

  private broadcast(): void {
    const room = this.room
    if (room === null) return
    for (const socket of this.ctx.getWebSockets()) {
      // A socket that closed between the change and this broadcast must not
      // cost the players after it their snapshot.
      try {
        const attachment = this.attachmentOf(socket)
        if (this.isBoard(attachment)) this.sendDealer(socket, dealerViewFor(room.game))
        else this.send(socket, viewFor(room.game, attachment.seat))
      } catch {
        continue
      }
    }
  }

  private send(socket: WebSocket, state: ClientState): void {
    socket.send(JSON.stringify({ type: 'state', state }))
  }

  private sendDealer(socket: WebSocket, state: DealerState): void {
    socket.send(JSON.stringify({ type: 'dealer_state', state }))
  }

  /** The room's owner: the one identity that may deal and open a street. */
  private isDealer(playerId: string): boolean {
    const dealer = this.room?.game.dealer ?? null
    return dealer !== null && dealer === playerId
  }

  /**
   * Whether a connection is the board: it asked for the dealer's view, and the
   * account it carries is the room's dealer. Any other connection is a player's,
   * even when it asked — what a seat may do is decided by `isDealer` alone, and
   * the seat a player's connection holds is theirs whatever it asked for.
   */
  private isBoard(attachment: Attachment): boolean {
    return attachment.view === 'dealer' && this.isDealer(attachment.playerId)
  }

  private fail(socket: WebSocket, code: WireCode): void {
    socket.send(JSON.stringify({ type: 'error', code }))
  }

  private attachmentOf(socket: WebSocket): Attachment {
    // Written in `fetch` before the socket is handed back, so the fallback is
    // only reached by a socket that never got one.
    const stored = socket.deserializeAttachment() as Attachment | null
    return stored ?? { seat: null, playerId: '', view: 'player' }
  }

  /** A seat is live while a socket holds it. */
  private isLive(seat: number): boolean {
    return this.ctx
      .getWebSockets()
      .some((socket) => this.attachmentOf(socket).seat === seat)
  }
}

function isAction(value: unknown): value is ActionType {
  return typeof value === 'string' && ACTIONS.includes(value)
}

/** The message as an object, or null when it is not one. */
function parseMessage(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}
