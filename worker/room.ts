import { DurableObject } from 'cloudflare:workers'
import {
  act,
  autoOpenAllIn,
  cancelMove,
  canDeal,
  clearHand,
  createGame,
  dealerViewFor,
  dealsItself,
  joinSeat,
  leaveSeat,
  MAX_SEATS,
  muckHand,
  nextHandSeat,
  openHand,
  playerAt,
  playerById,
  requestMove,
  revealShowdown,
  revealStreet,
  reviveSeat,
  setAway,
  showdownComplete,
  showdownUndecided,
  startHand,
  startsFirstHand,
  viewFor,
  waitingForSeat,
  waitsForPeople,
  type ActionType,
  type ClientState,
  type DealerState,
  type ErrorCode,
  type Game,
  type NextDeal,
  type RoomMode,
  type ShowdownClock,
} from '../game/engine'
import { extractHandPlayers, loggedAction, type LoggedAction } from '../game/stats'
import { authenticatedUserId } from './auth/identity'
import type { Env } from './env'

/** How long a room lives with nothing happening in it, before its storage goes. */
const ROOM_TTL_MS = 6 * 60 * 60 * 1000

/**
 * How long a table nobody is connected to is kept, measured from the last socket
 * closing: a seat is held for the socket that dropped, so a reconnect can arrive
 * — but one that does not is a phone somebody walked away with, and the table
 * behind it is one nobody can join.
 */
const EMPTY_TTL_MS = 15 * 60 * 1000

/** How long the table waits after the last change before dealing the next hand. */
const DEAL_DELAY_MS = 5_000

/**
 * How many connections one room holds at once: a socket for each seat, one for
 * the dealer's board, and one more for a phone that dropped and reconnected
 * before the room saw the old socket go. A connection past this is refused at the
 * handshake, so nobody holds a table open with sockets no player is behind.
 */
export const MAX_SOCKETS = MAX_SEATS + 2

/**
 * How many messages one connection may send inside the window below, and how long
 * that window is. A person's presses come a handful a second — and each of them
 * costs every other seat a snapshot — while only a script sends faster. What is
 * past the allowance is dropped rather than answered: the room's job under a
 * flood is to spend nothing on it, and one error per message would be the flood
 * with another send attached to each.
 */
export const MESSAGE_LIMIT = 20
const MESSAGE_WINDOW_MS = 1_000

/**
 * How long the board waits after the betting closes before the street is opened.
 * Short enough that nobody wonders whether the room has noticed, long enough
 * that the chips that just went in can be read before the cards land.
 */
const REVEAL_DELAY_MS = 2_000

/**
 * How long the table waits after the last action before it offers the open
 * button. Long enough to read what the river did, short enough that a seat is not
 * left wondering whether its press went in.
 */
const SHOWDOWN_OPEN_MS = 1_000

/**
 * How long the opened hands stand before the result is read. The table is showing
 * its cards; a hand that was mucked or opened automatically does not wait it out.
 */
const SHOWDOWN_RESULT_MS = 3_000

const ACTIONS: readonly string[] = ['check', 'call', 'bet', 'fold', 'allin']

const DEALER_ACTIONS: readonly string[] = ['deal', 'reveal', 'close']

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
  /**
   * When the last socket closed, or null while somebody is connected. The empty
   * TTL is measured from here and not from `lastActivity`: a phone that drops
   * after a quiet spell has still only just dropped.
   */
  emptyAt: number | null
  /** Every action of the hand in progress, in order, for the statistics. */
  actions: LoggedAction[]
  /**
   * When the hand on the table settled into its open sequence, or null when no
   * sequence is running. Wall clock, because the alarm and the phones read it.
   */
  showdownAt: number | null
  /**
   * When the last seat opened or mucked, or null while one still has to. The
   * room's own wait to the result is measured from here: `showdownResultAt` is
   * this plus the reading time, and the room reads the result at that moment.
   */
  showdownResultSince: number | null
  /**
   * When the room reads the result of that sequence, or null while a seat still
   * has to open or muck. Null after a result too: the clock has done its work.
   */
  showdownResultAt: number | null
}

/**
 * A room as it reads back from storage, with a default for every field a room
 * stored before that field existed does not have.
 *
 * The stored game outlives the code that wrote it, so a deploy meets rooms whose
 * shape is older than this one's. `undefined` is not the same default for all of
 * them: it would read as a dealer being present, a street waiting to be opened, a
 * hand decided by comparing hands, a move waiting for the next deal, or a hand
 * whose name is looked up from a category that is not there. Each is given what
 * the room that stored it meant, and a field already there is left alone.
 */
export function restoredRoom(stored: Stored): Stored {
  return {
    ...stored,
    emptyAt: stored.emptyAt ?? null,
    actions: stored.actions ?? [],
    showdownAt: stored.showdownAt ?? null,
    showdownResultSince: stored.showdownResultSince ?? null,
    showdownResultAt: stored.showdownResultAt ?? null,
    game: {
      ...stored.game,
      dealer: stored.game.dealer ?? null,
      awaitingReveal: stored.game.awaitingReveal ?? false,
      wentToShowdown: stored.game.wentToShowdown ?? false,
      riverAggressor: stored.game.riverAggressor ?? null,
      showdown: stored.game.showdown ?? null,
      players: (stored.game.players ?? []).map((player) => ({
        ...player,
        away: player.away ?? false,
        waitingForBigBlind: player.waitingForBigBlind ?? false,
        moveTo: player.moveTo ?? null,
        value: player.value ?? null,
        // A room stored while `game/` still named the hand holds the value it
        // was named from, so the category comes back from there.
        handCategory: player.handCategory ?? player.value?.category ?? null,
      })),
    },
  }
}

/** The settings a room takes when it is created: its blinds, its size and its dealer. */
export interface RoomSettings {
  smallBlind: number
  bigBlind: number
  seats: number
  /** The big blind's ante, in chips. Omitted: the table plays without one. */
  ante?: number
  /**
   * How the table is run. Omitted: the creator deals it, which is what every room
   * made before the room could be dealerless asked for.
   */
  mode?: RoomMode
  /** The verified identity that created the room: it deals and opens the board. */
  dealer?: string
}

/**
 * One object per room, and the only authority over that room's state. The rules
 * live in `game/` and know nothing about sockets; this class decides who is
 * asking, keeps the game in SQLite-backed storage and sends each player a
 * snapshot filtered to themselves.
 *
 * A socket closing needs no handler and is not a player leaving: the seat is
 * held so the phone that dropped lands back on it, and only `leave`, the dealer's
 * `close` or the room's own timer gives a seat up.
 */
export class Room extends DurableObject<Env> {
  private room: Stored | null = null
  /**
   * The room was closed for good. Its game is gone, and the code stays dead: a
   * connection to it is told the table has closed rather than being handed a new
   * room under the same four characters.
   */
  private closed = false
  /**
   * The messages each connection has sent recently, for the window above. In
   * memory and nowhere else: a rate is not a fact about the table, so hibernation
   * losing it costs only a measurement started again.
   */
  private readonly recent = new WeakMap<WebSocket, number[]>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Hibernation drops everything in memory, so the game is read back before
    // the first message is handled.
    ctx.blockConcurrencyWhile(async () => {
      const stored = (await ctx.storage.get<Stored>('room')) ?? null
      this.closed = (await ctx.storage.get<boolean>('closed')) ?? false
      this.room = stored === null ? null : restoredRoom(stored)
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

    if (this.closed) return this.closedSocket()

    // A room is made by `/init` and by nothing else. A code nobody made is
    // answered here, before any socket or storage: a guest token is the one
    // anyone can mint, so without this a script fills the namespace with tables
    // nobody is sitting at and pays for each of them.
    const room = this.room
    if (room === null) return new Response('room_not_found', { status: 404 })
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) {
      return new Response('too_many_connections', { status: 429 })
    }

    // Somebody is here again: the clock that closes a table nobody is connected
    // to stops, and the next check is the deal or the idle TTL again.
    if (room.emptyAt !== null) {
      room.emptyAt = null
      await this.persist()
    }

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
    pair[1].serializeAttachment(attachment)
    // The seat a connection holds is the game's, not this request's: it is read
    // back after the attachment exists so that the one rule covers a reconnect, a
    // seat given up mid-hand, and a player who moved at the deal.
    this.followSeats()
    const held = this.attachmentOf(pair[1])
    if (this.isBoard(held)) {
      const clock = this.showdownClock(room)
      this.sendDealer(pair[1], dealerViewFor(room.game, clock))
    } else {
      this.sendPlayer(pair[1], held.seat)
    }

    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  /**
   * Answer a connection to a table that is gone. The socket opens only to carry
   * `room_closed` and is then shut: a client that kept the address is told what
   * happened, instead of being sat at a new table under an old code.
   */
  private closedSocket(): Response {
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1])
    pair[1].send(JSON.stringify({ type: 'room_closed' }))
    pair[1].close(1000, 'room closed')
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
    this.room = {
      game,
      lastActivity: Date.now(),
      emptyAt: null,
      actions: [],
      showdownAt: null,
      showdownResultSince: null,
      showdownResultAt: null,
    }
    // A closed room's code is free again: nothing of that table is left.
    this.closed = false
    await this.ctx.storage.delete('closed')
    await this.persist()
    return Response.json(
      { code: game.roomId, smallBlind: game.smallBlind, bigBlind: game.bigBlind, seats: game.seats },
      { status: 201 },
    )
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    // Nothing is read, parsed or answered for a connection past its allowance:
    // the flood is the thing to spend nothing on.
    if (this.tooFast(socket)) return
    const text = typeof message === 'string' ? message : new TextDecoder().decode(message)
    const payload = parseMessage(text)
    const room = this.room
    // A socket that outlived its room has no game to act on.
    if (payload === null || room === null) return this.fail(socket, 'invalid_message')

    if (payload.type === 'join') return this.join(room, socket, payload.seat)
    if (payload.type === 'move') return this.move(room, socket, payload.seat)
    if (payload.type === 'action') return this.take(room, socket, payload.action, payload.amount)
    if (payload.type === 'away') return this.away(room, socket, payload.away)
    if (payload.type === 'revive') return this.revive(room, socket)
    if (payload.type === 'dealer') return this.dealer(room, socket, payload.action)
    if (payload.type === 'showdown') return this.showdown(room, socket, payload.action)
    if (payload.type === 'leave') return this.leave(room, socket)
    return this.fail(socket, 'invalid_message')
  }

  /**
   * The room's own timer: deal the next hand, open the street the betting
   * closed, and close a table that is over — nobody connected for the empty TTL,
   * or nothing happening in it for the whole one. A room with a dealer makes the
   * same two moves it does, because the board is a screen that can go to sleep
   * and the table must not stop with it.
   */
  async alarm(): Promise<void> {
    const room = this.room
    if (room === null) return
    const now = Date.now()

    // A seat outlives the socket that dropped, so only the absence of every
    // socket tells a table somebody walked away from apart from one whose
    // players are thinking.
    if (this.ctx.getWebSockets().length === 0) {
      if (room.emptyAt === null) {
        // A room stored before this clock existed, or one whose close event was
        // lost: start it now rather than closing a table nobody measured.
        room.emptyAt = now
        await this.ctx.storage.put('room', room)
      }
      if (now >= room.emptyAt + EMPTY_TTL_MS) return this.closeRoom()
    }
    if (now >= room.lastActivity + ROOM_TTL_MS) return this.closeRoom()

    // The open sequence is the room's own two beats — the all-in seats, then the
    // result — and neither is a street or a deal.
    const open = room.game.showdown ?? null
    if (open !== null && !open.revealed) {
      await this.openShowdown(room)
      return
    }
    if (room.game.awaitingReveal) {
      await this.open(room)
      return
    }
    if (dealsItself(room.game)) {
      await this.deal(room)
      return
    }
    await this.schedule()
  }

  /**
   * The last socket going away starts the empty clock. It is not a player
   * leaving: the seat is held for the reconnect, and only `leave`, the dealer's
   * `close` or this clock gives it up.
   */
  async webSocketClose(): Promise<void> {
    const room = this.room
    if (room === null) return
    // Only the last socket out starts the clock. A close event can arrive for a
    // socket the object still counts, so this asks whether anybody is left.
    if (this.ctx.getWebSockets().length > 0) return
    room.emptyAt = Date.now()
    await this.ctx.storage.put('room', room)
    await this.schedule()
  }

  private newGame(settings: Partial<RoomSettings>): Game {
    return createGame({
      roomId: this.ctx.id.name ?? '',
      seats: settings.seats,
      mode: settings.mode,
      dealer: settings.dealer,
      smallBlind: settings.smallBlind,
      bigBlind: settings.bigBlind,
      ante: settings.ante,
    })
  }

  private async join(room: Stored, socket: WebSocket, requested: unknown): Promise<void> {
    if (typeof requested !== 'number') return this.fail(socket, 'seat_out_of_range')

    const attachment = this.attachmentOf(socket)
    if (attachment.seat === requested) {
      // Already there: the client is asking for the snapshot again.
      return this.sendPlayer(socket, requested)
    }
    if (attachment.seat !== null) return this.fail(socket, 'seat_taken')
    if (this.isLive(requested)) return this.fail(socket, 'seat_taken')

    const occupant = playerAt(room.game, requested)
    // A player who left mid-hand keeps the seat until the pots are paid, because
    // the chips in it are in the pot. The seat is not theirs to come back to and
    // not free yet either: either would leave a socket holding a seat that is
    // about to vanish, so the next seat round the table is the answer.
    if (occupant !== null && occupant.left) return this.fail(socket, 'seat_taken')
    // A socket that closed leaves its seat behind, and so does a seat whose chips
    // are gone. Only the player who holds it may take it back: anyone else asking
    // for that seat would be handed the cards in it, which is the one thing this
    // server must never do.
    const mine = occupant !== null && occupant.playerId === attachment.playerId
    let game = room.game

    if (occupant === null) {
      // An empty seat takes a new stack: that is what sitting down buys.
      const joined = joinSeat(game, requested, attachment.playerId)
      if (!joined.ok) return this.fail(socket, joined.code)
      game = joined.game
    } else if (!mine) {
      return this.fail(socket, 'seat_taken')
    }
    // A seat that is already held is left exactly as it is, even when its chips
    // are gone: refilling it would be an answer to the question such a seat is
    // waiting on, and a lost connection is not one of the two (`revive`, `leave`).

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
    // The statistics go in before the change is stored: an action can be the one
    // that settles a hand nobody is left to deal to, and storing that gives the
    // hand up — which leaves `record` nothing to write a hand from (issue #291).
    await this.record(room)
    await this.persist()
    this.broadcast()
  }

  /**
   * Ask to sit in another seat, or — with no seat — take back the request already
   * waiting. Nothing is dealt or opened here: the rules decide whether the move is
   * made now — nothing is running, so there is nothing to wait for — or waits for
   * the next deal, and the answer says which. A request that waits is the game's
   * own state, so a phone that drops and comes back has not lost it.
   */
  private async move(room: Stored, socket: WebSocket, target: unknown): Promise<void> {
    const attachment = this.attachmentOf(socket)
    if (attachment.seat === null) return this.fail(socket, 'not_seated')
    // One message carries both halves of the question, the way `away` does: the
    // seat asked for, or null for none.
    if (target === null) return this.takeBack(room, socket, attachment.seat)
    if (typeof target !== 'number') return this.fail(socket, 'seat_out_of_range')

    const outcome = requestMove(room.game, attachment.seat, target)
    if (!outcome.ok) return this.fail(socket, outcome.code)

    room.game = outcome.game
    // A move made now is a seat this connection holds: without this the next
    // snapshot would be built for the seat the player has just left.
    this.followSeats()
    await this.persist()
    this.announce(
      { type: 'move', status: outcome.status, from: attachment.seat, to: target },
      attachment.playerId,
    )
    // A chair changing is the table's own news, whether it changed now or at the
    // deal: the answer above is the request, and this is the seat going round.
    if (outcome.status === 'applied') {
      this.announce({ type: 'move_applied', from: attachment.seat, to: target })
    }
    this.broadcast()
  }

  /**
   * Take back the move this connection asked for. A chair does not change, so
   * there is no news for the table to hear: the request is in the snapshot —
   * every seat is sent its own again, the one that asked included — and the
   * request being gone is in it too (`moveTo`).
   */
  private async takeBack(room: Stored, socket: WebSocket, seat: number): Promise<void> {
    const outcome = cancelMove(room.game, seat)
    if (!outcome.ok) return this.fail(socket, outcome.code)
    room.game = outcome.game

    await this.persist()
    this.broadcast()
  }

  /**
   * Step away from the table, or come back to it. Unlike a join or a dealer's
   * move this has no phase to be in — the seat and the chips on it are kept
   * whatever the table is doing — but a seat holding a hand is refused: stepping
   * away is not a fold somebody else's hand makes for them.
   */
  private async away(room: Stored, socket: WebSocket, away: unknown): Promise<void> {
    const seat = this.attachmentOf(socket).seat
    if (seat === null) return this.fail(socket, 'not_seated')
    if (typeof away !== 'boolean') return this.fail(socket, 'invalid_message')

    const outcome = setAway(room.game, seat, away)
    if (!outcome.ok) return this.fail(socket, outcome.code)
    room.game = outcome.game

    await this.persist()
    this.broadcast()
  }

  /**
   * Buy back in after being cleaned out. The seat is the connection's own, so
   * there is nobody to name: the rules refuse a seat with chips on it, and one
   * whose chips are in a hand that may still pay it back.
   */
  private async revive(room: Stored, socket: WebSocket): Promise<void> {
    const seat = this.attachmentOf(socket).seat
    if (seat === null) return this.fail(socket, 'not_seated')

    const outcome = reviveSeat(room.game, seat)
    if (!outcome.ok) return this.fail(socket, outcome.code)
    room.game = outcome.game

    await this.persist()
    this.broadcast()
  }

  /**
   * A player giving up their seat for good. A socket that merely closes keeps its
   * seat for a reconnect; this one hands it back, so the table does not go on
   * showing a player who has gone home.
   */
  private async leave(room: Stored, socket: WebSocket): Promise<void> {
    const attachment = this.attachmentOf(socket)
    // The dealer holds no seat, and its way out is closing the table.
    if (attachment.seat === null) return

    const settledBefore = room.game.phase === 'showdown'
    room.game = leaveSeat(room.game, attachment.seat)
    // A seat that gave the table up is not going to show its hand: the sequence
    // reads what is left of it rather than waiting on a player who has gone.
    this.settleShowdown(room, false)
    socket.serializeAttachment({ ...attachment, seat: null } satisfies Attachment)
    // A table that deals itself and has nobody left at it has nothing to keep.
    // One with a dealer stays: the dealer is still there to seat the next player.
    if (room.game.dealer === null && room.game.players.length === 0) {
      return this.closeRoom()
    }
    // The last opponent going home settles the hand, and a settled hand is
    // written here because nothing else will: the next `record` runs when a new
    // hand has been dealt, by which time the phase is no longer the showdown. It
    // goes before the change is stored, because storing it may give the hand up —
    // this leave can be the one that leaves nobody holding it (issue #291).
    if (!settledBefore && room.game.phase === 'showdown') await this.record(room)
    await this.persist()
    this.broadcast()
  }

  /**
   * The dealer's moves: deal a hand, open the street the betting closed, or close
   * the table. The socket's identity is checked against the room's own dealer, so
   * a player who asks is refused and the game is left alone — except for the
   * moves a seat holds: the deals (`startsFirstHand`, `nextHandSeat`), and the one
   * close a room with nobody dealing it has, which is a seat's while that seat is
   * shown the room's wait (`waitingForSeat`). There is nobody else to start the
   * first hand, and nobody else to end a table that has no board.
   *
   * The room deals and opens for itself once the play has begun, so the moves left
   * to ask for by hand are the ones it never makes — the first hand, which is the
   * board's in a room with a dealer and any seat's in a room without one, and the
   * hand a showdown leaves standing while the seat that won it is at the table
   * (`dealsItself` deals that one once every winner has gone). A street is
   * nobody's: the room opens every one of them on its own beat (issue #252).
   * Asking for a move that is not due is refused and changes nothing, which is
   * also what keeps a manual move from landing twice on the one the room has
   * already made.
   */
  private async dealer(room: Stored, socket: WebSocket, action: unknown): Promise<void> {
    const attachment = this.attachmentOf(socket)
    const player = playerById(room.game, attachment.playerId)
    const starting = action === 'deal' && startsFirstHand(room.game, player)
    const advancing =
      action === 'deal' &&
      player !== null &&
      nextHandSeat(room.game) === player.seat &&
      !this.held(room)
    // A waiting room has no dealer behind it to ask when it was made dealerless,
    // and its seats are the only people at it: the disband button on the waiting
    // screen is theirs. The question is the screen's own (`waitingForSeat`), so a
    // seat sent the wait is never offered a press the room then refuses. A hand in
    // progress is not that room, and `deal`/`reveal` are never a seat's, so the
    // permission is closing and nothing else.
    const closing =
      action === 'close' && player !== null && waitingForSeat(room.game, player.seat)
    if (!starting && !advancing && !closing && !this.isDealer(attachment.playerId)) {
      return this.fail(socket, 'not_dealer')
    }
    if (typeof action !== 'string' || !DEALER_ACTIONS.includes(action)) {
      return this.fail(socket, 'invalid_message')
    }
    if (action === 'close') return this.closeRoom()
    if (action === 'deal') {
      if (await this.deal(room)) return
      // The seat that holds the settled hand has pressed 続ける, and there is no
      // hand to deal after it: the press is the way back to the wait rather than a
      // move the room refuses, and the room takes the hand with it (issue #291).
      if (advancing) return this.giveUp(room)
      return this.fail(socket, 'wrong_phase')
    }
    if (!(await this.open(room))) return this.fail(socket, 'nothing_to_reveal')
  }

  /**
   * Deal a hand, as the dealer's move and the room's own. Answers whether it
   * dealt one: with nobody to deal to the game is left as it is, action log
   * included, because the statistics of the hand that just settled were read
   * from that log.
   */
  private async deal(room: Stored): Promise<boolean> {
    // The hand on the table is read before another one is dealt: the seats have
    // not shown their cards yet, and a deal now would take the table past them.
    if (this.held(room)) return false
    if (!canDeal(room.game)) return false
    // The deal is where the moves asked for during the last hand are made or
    // dropped, and the game keeps no record of which: the seat each of them asked
    // for is read here, and the seat that player holds after the deal says what
    // became of it.
    const pending = room.game.players
      .filter((player) => player.moveTo !== null && player.playerId !== null)
      .map((player) => ({
        playerId: player.playerId as string,
        from: player.seat,
        to: player.moveTo as number,
      }))
    room.game = startHand(room.game)
    room.actions = []
    // The seats are new, so every connection follows its account to the seat it
    // holds now before anything is sent: a snapshot built for the seat somebody
    // has just left would be another player's.
    this.followSeats()
    await this.persist()
    // The blinds alone can put everyone all in, which settles the hand before
    // anybody has acted.
    await this.record(room)
    for (const asked of pending) {
      const player = playerById(room.game, asked.playerId)
      if (player !== null && player.seat === asked.to) {
        // A seat changing is the table's own news: it is read across the felt.
        this.announce({ type: 'move_applied', from: asked.from, to: asked.to })
      } else {
        // A request that did not happen is the player's: the seat it wanted is
        // somebody else's now, and nobody else needs to read that off a phone.
        this.announce(
          { type: 'move_cancelled', from: asked.from, to: asked.to, code: 'seat_taken' },
          asked.playerId,
        )
      }
    }
    this.broadcast()
    return true
  }

  /**
   * Give the settled hand up and put the room back to waiting for people: it is
   * what the press a seat holds means once there is no hand to deal after it. The
   * statistics of that hand are already written, so the hand itself is the room's
   * to drop.
   */
  private async giveUp(room: Stored): Promise<void> {
    room.game = clearHand(room.game)
    await this.persist()
    this.broadcast()
  }

  /**
   * Open the street the betting closed, as the dealer's move and the room's own.
   * Answers whether it opened one: a street nobody closed has nothing to open.
   */
  private async open(room: Stored): Promise<boolean> {
    const outcome = revealStreet(room.game)
    if (!outcome.ok) return false
    room.game = outcome.game
    await this.persist()
    // Opened on the river, the hand settles without another player acting, so
    // the statistics are written here and not only from `take`.
    await this.record(room)
    this.broadcast()
    return true
  }

  /**
   * The wait the room runs to the hand it deals itself: the change it is measured
   * from, and the moment its own timer deals. The alarm is read from this one
   * figure, so the hand is dealt at the end of the wait and not on a length of
   * its own.
   */
  private nextDeal(room: Stored): NextDeal | null {
    if (!dealsItself(room.game)) return null
    return { since: room.lastActivity, at: room.lastActivity + DEAL_DELAY_MS }
  }

  /**
   * Whether the hand on the table is still in its open sequence, with the clock to
   * run it. A sequence a stored room carries without one is read at once — the
   * engine's own fallback — so it holds nothing.
   */
  private held(room: Stored): boolean {
    const open = room.game.showdown ?? null
    return open !== null && !open.revealed && room.showdownAt !== null
  }

  /** The room's clock for the open sequence, or null when the table is not in one. */
  private showdownClock(room: Stored): ShowdownClock | null {
    const open = room.game.showdown ?? null
    if (open === null || room.showdownAt === null) return null
    return {
      since: room.showdownAt,
      openAt: room.showdownAt + SHOWDOWN_OPEN_MS,
      resultSince: room.showdownResultSince,
      resultAt: room.showdownResultAt,
    }
  }

  /**
   * The next beat of the open sequence: the all-in seats the room opens itself,
   * then the result. The sequence runs on its own clock — a seat that is thinking
   * is waited for, so there may be no second beat at all.
   */
  private sequenceWakeAt(room: Stored): number | null {
    const open = room.game.showdown ?? null
    if (room.game.phase !== 'showdown' || open === null || open.revealed) return null
    if (room.showdownAt === null) return null
    const allIn = room.game.players.some(
      (player) => player.allIn && showdownUndecided(room.game, player.seat),
    )
    const autoAt = allIn ? room.showdownAt + SHOWDOWN_OPEN_MS : Number.POSITIVE_INFINITY
    const resultAt = room.showdownResultAt ?? Number.POSITIVE_INFINITY
    const wake = Math.min(autoAt, resultAt)
    return Number.isFinite(wake) ? wake : null
  }

  /**
   * The room's own moves through the open sequence: turn up the all-in seats one
   * beat after the action ended, and read the result when its clock is up. A
   * hand nobody has finished deciding is left alone — the sequence waits for its
   * seats, and the alarm is re-armed for whatever comes next.
   */
  private async openShowdown(room: Stored): Promise<void> {
    const now = Date.now()
    const at = room.showdownAt ?? now
    let changed = false
    if (now >= at + SHOWDOWN_OPEN_MS) {
      const opened = autoOpenAllIn(room.game)
      if (opened !== room.game) {
        room.game = opened
        changed = true
        // An all-in seat has no decision to make, and nobody is waiting to see a
        // hand it chose to show: the table does not hold the three seconds for
        // the room's own open (issue #267's motion note).
        if (room.showdownResultAt === null && showdownComplete(room.game)) {
          room.showdownResultSince = now
          room.showdownResultAt = now
        }
      }
    }
    if (room.showdownResultAt !== null && now >= room.showdownResultAt) {
      room.game = revealShowdown(room.game)
      changed = true
    }
    if (!changed) return this.schedule()
    await this.persist()
    this.broadcast()
  }

  /**
   * A seat opening its hand or giving it up. The room has already paid the pots:
   * this is the table reading them, and the rules decide who may do what. A press
   * before the room's beat is refused, and so is a muck by a hand that is not
   * losing to one already shown.
   */
  private async showdown(room: Stored, socket: WebSocket, action: unknown): Promise<void> {
    const seat = this.attachmentOf(socket).seat
    if (seat === null) return this.fail(socket, 'not_seated')
    if (action !== 'open' && action !== 'muck') return this.fail(socket, 'invalid_message')
    const at = room.showdownAt
    const open = room.game.showdown ?? null
    if (room.game.phase !== 'showdown' || open === null || open.revealed || at === null) {
      return this.fail(socket, 'nothing_to_open')
    }
    if (Date.now() < at + SHOWDOWN_OPEN_MS) return this.fail(socket, 'nothing_to_open')

    const outcome = action === 'open' ? openHand(room.game, seat) : muckHand(room.game, seat)
    if (!outcome.ok) return this.fail(socket, outcome.code)
    room.game = outcome.game
    // The result waits three seconds for the last hand turned up, and not for a
    // hand given up: nobody is going to read a hand that was mucked.
    this.settleShowdown(room, action === 'open')
    await this.persist()
    this.broadcast()
  }

  /**
   * Start the result clock once every seat still in the hand has opened or
   * mucked. `wait` is for a hand turned up by its seat; one given up, or one
   * whose player left the table, reads at once. The room's own open of the
   * all-in seats does not come through here — `openShowdown` reads that result
   * at once too (issue #267's motion note).
   */
  private settleShowdown(room: Stored, wait: boolean): void {
    const open = room.game.showdown ?? null
    if (open === null || open.revealed || room.showdownResultAt !== null) return
    if (!showdownComplete(room.game)) return
    const now = Date.now()
    room.showdownResultSince = now
    room.showdownResultAt = wait ? now + SHOWDOWN_RESULT_MS : now
    if (room.showdownResultAt <= now) room.game = revealShowdown(room.game)
  }

  /**
   * End the room: every socket is told the table has closed, its game goes, and
   * the code is left dead. Closing is what a dealer does instead of leaving a
   * seat, and it is also how a table nobody is left at ends.
   */
  private async closeRoom(): Promise<void> {
    this.room = null
    this.closed = true
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(JSON.stringify({ type: 'room_closed' }))
        socket.close(1000, 'room closed')
      } catch {
        // A socket that closed between the change and this loop has nothing to
        // be told, and must not cost the players after it their message.
      }
    }
    await this.ctx.storage.deleteAll()
    // Nothing of the table is kept but the fact that it was closed: this is what
    // stops the next connection from making a new room at the same address.
    await this.ctx.storage.put('closed', true)
  }

  /**
   * Store the room, and arm whatever it is waiting on.
   *
   * A hand nobody holds and nobody can be dealt after is given up here, so that no
   * room is stored standing on a result the table has no hand for: the wait the
   * seats fall back to carries none of it (issue #291). A settle therefore writes
   * its statistics before it gets here — `take` and `leave` do — and the settles
   * `deal` and `open` can make are not given up at all: neither has had its cards
   * read yet (`loose`), and `record` runs right after them.
   */
  private async persist(): Promise<void> {
    const room = this.room
    if (room === null) return
    if (waitsForPeople(room.game)) room.game = clearHand(room.game)
    const now = Date.now()
    room.lastActivity = now
    // A settled showdown starts its clock on the change that settled it, and the
    // clock belongs to the hand: the next deal clears both, and a hand a fold
    // settled has none. The room keeps it rather than the game, so a snapshot is
    // built without the engine having to know how long a wait is.
    const open = room.game.showdown ?? null
    if (room.game.phase === 'showdown' && open !== null) {
      room.showdownAt = room.showdownAt ?? now
    } else {
      room.showdownAt = null
      room.showdownResultSince = null
      room.showdownResultAt = null
    }
    await this.ctx.storage.put('room', room)
    await this.schedule()
  }

  /**
   * The room's next timer: the move it makes on its own — the street it opens, or
   * the hand it deals — the moment a table nobody is connected to has been empty
   * long enough to close, or the idle TTL that ends a room nothing has happened
   * in.
   */
  private async schedule(): Promise<void> {
    const room = this.room
    if (room === null) return
    let wakeAt = room.lastActivity + ROOM_TTL_MS
    const deal = this.nextDeal(room)
    if (room.game.awaitingReveal) wakeAt = Math.min(wakeAt, room.lastActivity + REVEAL_DELAY_MS)
    // The same figure the phones are sent: the wait and this alarm end together.
    else if (deal !== null) wakeAt = Math.min(wakeAt, deal.at)
    const sequenceAt = this.sequenceWakeAt(room)
    if (sequenceAt !== null) wakeAt = Math.min(wakeAt, sequenceAt)
    const emptyAt = room.emptyAt === null ? Number.POSITIVE_INFINITY : room.emptyAt + EMPTY_TTL_MS
    await this.ctx.storage.setAlarm(Math.min(wakeAt, emptyAt))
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

  /**
   * Point every connection at the seat its account holds. The seat on an
   * attachment is a cache of the game's, and it is written by three things that
   * move a player: sitting down, a move made at the deal, and a leave — so it is
   * read back from the game whenever the game's seats may have changed, rather
   * than patched at each of them. A player who left mid-hand still holds the seat
   * until the pots are paid, and it is not theirs to reconnect into.
   */
  private followSeats(): void {
    const game = this.room?.game
    if (game === undefined || game === null) return
    for (const socket of this.ctx.getWebSockets()) {
      try {
        const attachment = this.attachmentOf(socket)
        // The board holds no seat, whatever account it carries.
        if (this.isBoard(attachment)) continue
        const held = playerById(game, attachment.playerId)
        const seat = held === null || held.left ? null : held.seat
        if (seat !== attachment.seat) socket.serializeAttachment({ ...attachment, seat })
      } catch {
        continue
      }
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
        if (this.isBoard(attachment)) this.sendDealer(socket, dealerViewFor(room.game, this.showdownClock(room)))
        else this.sendPlayer(socket, attachment.seat)
      } catch {
        continue
      }
    }
  }

  /**
   * One player's snapshot: the game filtered to their seat, and the room's own
   * clock on it. Both are read here rather than by each caller, so a state cannot
   * go out with a clock the alarm does not agree with.
   */
  private sendPlayer(socket: WebSocket, seat: number | null): void {
    const room = this.room
    if (room === null) return
    const state: ClientState = viewFor(
      room.game,
      seat,
      this.nextDeal(room),
      this.showdownClock(room),
    )
    socket.send(JSON.stringify({ type: 'state', state }))
  }

  private sendDealer(socket: WebSocket, state: DealerState): void {
    socket.send(JSON.stringify({ type: 'dealer_state', state }))
  }

  /**
   * One of the room's own messages — not a snapshot — to every connection, or to
   * the connections of one account. A socket that closed between the change and
   * this loop has nothing to be told and must not cost the ones after it theirs.
   */
  private announce(message: unknown, playerId?: string): void {
    const body = JSON.stringify(message)
    for (const socket of this.ctx.getWebSockets()) {
      try {
        if (playerId !== undefined && this.attachmentOf(socket).playerId !== playerId) continue
        socket.send(body)
      } catch {
        continue
      }
    }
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

  /**
   * Whether this connection has spent its allowance for the window. The sliding
   * window counts the messages that were read, so a flood does not keep extending
   * the silence it is answered with. The count belongs to the connection and not
   * to the player: the dealer's account holds a board and a seat at once, and
   * those are two of them.
   */
  private tooFast(socket: WebSocket): boolean {
    const now = Date.now()
    const recent = (this.recent.get(socket) ?? []).filter((at) => now - at < MESSAGE_WINDOW_MS)
    this.recent.set(socket, recent)
    if (recent.length >= MESSAGE_LIMIT) return true
    recent.push(now)
    return false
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
