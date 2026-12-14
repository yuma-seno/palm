import { createDeck, cryptoRandom, shuffle, type Card, type Random } from './cards'
import { compare, evaluate, usedOnBoard, type HandValue } from './hand'

/**
 * No-limit Texas hold'em for 2–9 players, as a pure module: no socket, no clock,
 * no storage, no Worker runtime. The Room Durable Object owns an instance of
 * `Game` and is the only thing that persists or delivers it.
 */

export type Phase = 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown'

/**
 * What a client may do. There is no `raise`: a raise is `bet` with an amount
 * above the current bet, which is what the fixed wire contract carries.
 */
export type ActionType = 'check' | 'call' | 'bet' | 'fold' | 'allin'

export type ErrorCode =
  | 'invalid_action'
  | 'invalid_amount'
  | 'not_seated'
  | 'seat_taken'
  | 'seat_out_of_range'
  | 'wrong_phase'
  | 'not_your_turn'
  | 'in_hand'
  | 'nothing_to_call'
  | 'cannot_check'
  | 'not_enough_chips'
  | 'nothing_to_reveal'
  | 'nothing_to_revive'
  | 'nothing_to_open'
  | 'cannot_muck'

export interface ActionResult {
  action: ActionType
  amount: number
}

export interface Player {
  seat: number
  /** The verified identity that sat down, filled in by the Room; null in a test. */
  playerId: string | null
  stack: number
  /** The stack held when the hand in progress was dealt: the hand's `delta` is measured from it. */
  stackAtStart: number
  /** Dealt into the hand in progress. A player who sat down mid-hand waits for the next. */
  inHand: boolean
  /**
   * Stepped away from the table: the seat and the chips on it are kept, and the
   * hands dealt while the seat is away are dealt without it.
   */
  away: boolean
  /**
   * Come back from a step away, and the big blind has not reached the seat since:
   * the seat is in the ring the button and the blinds walk — that is what brings
   * the big blind round to it — but it is dealt nothing until it posts one.
   */
  waitingForBigBlind: boolean
  /**
   * The seat this player asked to move to, waiting for the next deal to make the
   * move. A request is not a player at that seat: it can be taken from under the
   * request, which is what cancels the move.
   */
  moveTo: number | null
  hole: Card[]
  /** Chips committed in the current betting round. */
  bet: number
  /** Chips committed in the hand in progress; the pots are built from these. */
  totalBet: number
  folded: boolean
  allIn: boolean
  /** Has acted since the last bet or raise. */
  acted: boolean
  result: ActionResult | null
  /**
   * The category of the hand this player turned over at the showdown, as
   * `game/hand` numbers them; null during a hand and after a fold. The name is
   * the reader's language's, so it is not decided here — the display looks it up.
   */
  handCategory: number | null
  /**
   * The hand the showdown read for this seat, kept for the open sequence: a seat
   * may muck only while an opened hand beats this one. Null before a showdown,
   * and for a hand a fold settled. Never sent — `viewFor` reads it to answer a
   * question, and the answer that leaves is a yes or a no.
   */
  value: HandValue | null
  /**
   * Left the table while the hand in progress was running. Out of the betting
   * like a folded player, but still here because their chips are in the pot:
   * `settle` drops the seat once the pots are paid.
   */
  left: boolean
}

/**
 * `seats` are the players whose `totalBet` reached this layer of the hand, so
 * they are the ones who can win it; `winners` is filled in when the hand settles.
 */
export interface Pot {
  amount: number
  seats: number[]
  winners: number[]
}

/**
 * The open sequence a settled showdown runs before its result is read.
 *
 * A hand that reached the showdown is decided already — the pots are paid before
 * anybody is offered a button — but the table has not read it yet: every seat
 * still in the hand turns its cards up or gives them up, and the result is read
 * after them. The state here is the table's, not a screen's: who has shown, who
 * has thrown the hand away, and the one seat the room offers the first look to.
 * A seat's own permission to muck is not kept: it is a comparison against the
 * hands already opened, which `mayMuck` answers from `value`.
 */
export interface ShowdownOpen {
  /** The seats that turned their hand up, in the order they did. */
  opened: number[]
  /** The seats that gave their hand up without showing it, in the order they did. */
  mucked: number[]
  /**
   * The seat the room offers the first look to: the river's last aggressor, or
   * the best position when the river was checked around. A hint on the screen,
   * not a rule — anybody may open first.
   */
  first: number | null
  /** The result has been read: the pots and the hands are the table's from now on. */
  revealed: boolean
}

/**
 * How a table is run. A room with a dealer leaves each closed street waiting to
 * be opened: its own timer opens it two seconds after the last change, and a
 * dealer's `reveal` opens it sooner. A dealerless table, which is what a
 * phone-only room is, has no such wait — it opens each street as the betting
 * closes.
 *
 * The mode is the word the table is created with, and it lands in `Game.dealer`:
 * a dealerless room has no dealer to be, and every branch that would wait for
 * one — `advance`, the room's own alarm, the board's connection — already reads
 * that one fact. A field of its own would be a second copy of it to keep in step.
 */
export type RoomMode = 'dealer' | 'dealerless'

export interface Game {
  roomId: string
  /** How many seats this room has. Never more than `MAX_SEATS`. */
  seats: number
  /**
   * The verified identity that opened the room. Its board deals the room's first
   * hand, and it may open a closed street before the room's own timer does — from
   * its own connection or from a seat it took. The button is `button`, not this.
   * Null for a dealerless room, which deals and opens itself — and for a room
   * nobody created through the API, which has no dealer for the same reason:
   * nobody was named.
   */
  dealer: string | null
  /**
   * Betting has closed and the next street waits to be opened. A room with a
   * dealer opens it two seconds after the last change, or on the dealer's
   * `reveal` if that comes first; a dealerless room opens each street in the same
   * call, so it is never read set from outside.
   */
  awaitingReveal: boolean
  /**
   * The hand that reached `showdown` was decided by comparing hands rather than
   * by a fold. `settle` is the only writer and `startHand` clears it, so it
   * describes the hand just played: the room leaves the next hand to the seat
   * that won this one, and deals it itself after any other.
   */
  wentToShowdown: boolean
  /**
   * The seat that last bet or raised on the river, or null when the river was
   * checked around (or never bet into). The open sequence offers the first look
   * to this seat — with the best position standing in for it when the river had
   * no aggressor — so a hand that never reached the river leaves it null.
   */
  riverAggressor: number | null
  /**
   * The open sequence of the hand on the table: who has turned their hand up,
   * who has mucked, and whether the result has been read. Null between hands and
   * for a hand a fold settled, which has nothing to open — `settle` is the only
   * writer and `startHand` clears it. The timing is the room's, not the game's:
   * the engine says who may still act, and the room says when.
   */
  showdown: ShowdownOpen | null
  smallBlind: number
  bigBlind: number
  /**
   * Chips the big blind pays before the blinds, on top of them: the ante is in
   * the pot from the deal and is nobody's bet, so it neither sets the price to
   * call nor counts toward matching it. 0 for a table with no ante.
   */
  ante: number
  /**
   * Ante chips paid into this hand's pot. Kept apart from `totalBet` because the
   * pots are split by that figure: an ante in it becomes a level of its own, and
   * the big blind — the only seat that pays it — is paid it back as a side pot
   * nobody could match, which takes the ante out of the winner's share on every
   * hand.
   */
  antePaid: number
  startingStack: number
  phase: Phase
  hand: number
  button: number | null
  /**
   * The seats the blinds came from this hand. Public like the button: the ring
   * of badges on every phone is read from across the table, and heads-up the
   * button posts the small blind itself, which is why this is kept as the seats
   * the deal chose rather than worked out again by whoever draws them.
   */
  blinds: { small: number; big: number } | null
  players: Player[]
  deck: Card[]
  community: Card[]
  /** Chips to match in the current round. */
  currentBet: number
  /** Size of the last full bet or raise: the next one has to be at least as large. */
  lastRaise: number
  toAct: number | null
  pots: Pot[]
}

export const MIN_PLAYERS = 2
export const MAX_SEATS = 10
export const DEFAULT_SMALL_BLIND = 10
export const DEFAULT_BIG_BLIND = 20
/** 40 big blinds at the default 10/20 — 160BB at the 2/5 with ante 5 people actually play. */
export const DEFAULT_STACK = 800

export interface RoomConfig {
  roomId: string
  /** The table's size, decided when the room is created. Defaults to every seat. */
  seats?: number
  /**
   * How the table is run. Omitted: a dealer runs it, which is the one mode a room
   * could be created in before this key existed. A dealerless room keeps no
   * dealer, whatever identity the caller names beside it, so no street waits to
   * be opened.
   */
  mode?: RoomMode
  /**
   * The created room's owner, whose own `deal` and `reveal` are accepted on top of
   * what the room does by itself. Omitted: no owner, so the room is dealerless.
   */
  dealer?: string
  smallBlind?: number
  bigBlind?: number
  /** The big blind's ante, in chips. Omitted: no ante. */
  ante?: number
  startingStack?: number
}

export type Outcome = { ok: true; game: Game } | { ok: false; code: ErrorCode }

export function createGame(config: RoomConfig): Game {
  const smallBlind = config.smallBlind ?? DEFAULT_SMALL_BLIND
  const bigBlind = config.bigBlind ?? DEFAULT_BIG_BLIND
  return {
    roomId: config.roomId,
    seats: config.seats ?? MAX_SEATS,
    dealer: config.mode === 'dealerless' ? null : config.dealer ?? null,
    awaitingReveal: false,
    wentToShowdown: false,
    riverAggressor: null,
    showdown: null,
    smallBlind,
    bigBlind,
    ante: config.ante ?? 0,
    antePaid: 0,
    startingStack: config.startingStack ?? DEFAULT_STACK,
    phase: 'waiting',
    hand: 0,
    button: null,
    blinds: null,
    players: [],
    deck: [],
    community: [],
    currentBet: 0,
    lastRaise: bigBlind,
    toAct: null,
    pots: [],
  }
}

/**
 * Chips in the middle as the table reads them: the ante, which is in the pot
 * without being anybody's bet, plus each street's chips once that street's
 * betting has closed (issue #252).
 *
 * A bet still in front of a seat is not in it, so the number does not move while
 * the table is betting; the ante alone is what reads from the deal. It is the one
 * pot there is: the dealer's board and the phones are both built from this, so
 * neither screen can be counting something the other is not (issue #290).
 *
 * A hand that has settled has nothing left to call, and its chips are the pots
 * `settle` built — read from those rather than from the seats, because a seat that
 * left mid-hand is gone from the table with its chips already in them. The figure
 * stays there until the result is read, because until the showdown turns the hands
 * up nobody has been shown the hand, and the chips leave the middle as the figure
 * goes to zero at that moment. A hand a fold settled has nothing to open, so it
 * reads zero at once.
 */
function settledPot(game: Game): number {
  if (game.phase === 'waiting') return 0
  if (game.phase === 'showdown') {
    const read = game.showdown === null || game.showdown.revealed
    return read ? 0 : game.pots.reduce((sum, pot) => sum + pot.amount, 0)
  }
  return game.players.reduce((sum, player) => sum + player.totalBet - player.bet, game.antePaid)
}

export function playerAt(game: Game, seat: number): Player | null {
  return game.players.find((player) => player.seat === seat) ?? null
}

export function playerById(game: Game, playerId: string): Player | null {
  return game.players.find((player) => player.playerId === playerId) ?? null
}

/**
 * Whether a hand may be dealt: at least two players at the table with chips, and
 * no hand running. A seat that is away is not in the next hand, so it does not
 * count towards the two — a table where everybody else has stepped away waits
 * rather than dealing a hand nobody can play. A seat that has come back from a
 * step away does count: it is at the table, and `startHand` deals it rather than
 * leave a table of two short.
 */
export function canDeal(game: Game): boolean {
  if (game.phase !== 'waiting' && game.phase !== 'showdown') return false
  return dealtIn(game) >= MIN_PLAYERS
}

/** The seats a hand could be dealt to: chips on the seat, and a player not away. */
function dealtIn(game: Game): number {
  return game.players.filter((player) => player.stack > 0 && !player.away).length
}

/**
 * Whether the hand on the table is still running its open sequence: the cards are
 * not read yet, so the table is the seats' before it is the room's. Every move
 * that would read a seat off the chairs waits for it — a move between seats, and
 * the room giving the hand up.
 */
function showdownRunning(game: Game): boolean {
  const open = game.showdown ?? null
  return game.phase === 'showdown' && open !== null && !open.revealed
}

/**
 * Whether this seat is sent the room's wait rather than a hand — the wait being
 * the room's code and QR, the ring, and this seat's own way out and back
 * (`screens/SeatWait.tsx`).
 *
 * A room between hands is one: `clearHand` is what leaves a room in that state,
 * and it leaves no hand behind for anybody to read, so the wait is all there is.
 * The other is a settled hand that is not this seat's — a seat filled after the
 * hand settled was not dealt into it, so the pots paid it nothing and the result is
 * not its to read, and a connection with no seat holds nothing of it either. The
 * hand is still left standing for the seats that played it, and the press this seat
 * may hold is the wait's own button as much as the result screen's, so nothing is
 * taken from it but a screen that was never its (issue #260).
 *
 * The room's own close asks this question too, which is why it lives here rather
 * than inside `viewFor`: a seat shown the wait has the way out that screen carries,
 * and a button the room refuses is worse than none.
 */
export function waitingForSeat(game: Game, seat: number | null): boolean {
  if (game.phase === 'waiting') return true
  if (game.phase !== 'showdown') return false
  const player = seat === null ? null : playerAt(game, seat)
  return player === null || !player.inHand
}

/**
 * Whether the hand on the table is nobody's to read or press on any more: it has
 * settled, the table has read it, and no seat is still owed the result.
 *
 * A winner at the table is owed it — the press that says they are done with it is
 * theirs (`nextHandSeat`) — so a hand the showdown decided is loose only once every
 * winner has gone. A hand a fold settled was nobody's to press from the start.
 */
function loose(game: Game): boolean {
  if (game.phase !== 'showdown') return false
  if (game.showdown !== null && !game.showdown.revealed) return false
  return winningSeat(game) === null
}

/**
 * Whether the room deals the hand in front of it itself, without anybody asking.
 *
 * The first hand is never one of them: a room is made for people to gather at, and
 * the deal that starts the play waits for a person — the board in a room with a
 * dealer, and a seat in a room with none, as `startsFirstHand` says (issue #252:
 * the room starting it by itself was asked back out).
 *
 * After that the room deals every hand nobody holds: the hand after one the table
 * has finished with (`clearHand` leaves the room waiting for people with no press
 * to make), one a fold settled, and one the showdown decided whose winners have all
 * gone (issue #291). A hand with a winner still at the table is that seat's to deal
 * again — a timer that dealt over it would take the button out of their hand and
 * the result off the table before anybody had said they were done with it — and no
 * hand is dealt before the sequence on it has been read.
 */
export function dealsItself(game: Game): boolean {
  if (!canDeal(game)) return false
  if (game.phase === 'waiting') return game.hand > 0
  return loose(game)
}

/**
 * Whether the room gives the hand on the table up and waits for people instead:
 * there is nobody to deal to, and the hand is nobody's to read or press on
 * (`loose`).
 *
 * A room cannot stand on a result no hand can follow. It falls back to the wait
 * with the hand given up, and `clearHand` is what leaves nothing of it for the
 * seats that come back to the table to read (issue #291).
 */
export function waitsForPeople(game: Game): boolean {
  return !canDeal(game) && loose(game)
}

/**
 * Give the hand on the table up: the result is done with, and the room is back to
 * waiting for people.
 *
 * Everything the hand put on the table is dropped from the state — its board, its
 * pots, the cards on the seats and the sequence that read them — so a seat sent the
 * wait has nothing of it to read. What a hand leaves behind is the seat's stack and
 * the count of hands played, and those stay: the next hand is the one after this
 * one, and the button moves on from where it was.
 *
 * The statistics the hand wrote are already the room's (they are read at the
 * settle), so nothing here is still owed to anybody.
 */
export function clearHand(game: Game): Game {
  const next = clone(game)
  next.phase = 'waiting'
  next.blinds = null
  next.deck = []
  next.currentBet = 0
  next.lastRaise = next.bigBlind
  next.toAct = null
  resetHand(next)
  return next
}

/**
 * The two ends of the wait a room runs to a hand it deals itself: the change it
 * is measured from, and the moment it deals. Wall clock, because the room's own
 * alarm and every snapshot it sends are read from this one figure.
 */
export interface NextDeal {
  since: number
  at: number
}

/**
 * The seat a settled showdown leaves the next deal to: the main pot's winner, or
 * — when the pot was split — the best position among the seats that took a share
 * of it, which is the first one reached going back from the button.
 *
 * Read through the player in the seat rather than the seat alone: a winner's seat
 * is given back at the result screen and taken by the next player with chips, who
 * was not dealt this hand. The seat number is all that is left of a winner who has
 * gone, so the seat is theirs only while its player is still in the hand it paid
 * (`inHand`, which a seat filled at the result screen does not have).
 *
 * Null while a hand is running, for one nobody won by comparing hands, and once
 * every winner has gone.
 */
function winningSeat(game: Game): number | null {
  if (game.phase !== 'showdown' || !game.wentToShowdown) return null
  const dealt = game.players.filter((player) => player.inHand).map((player) => player.seat)
  return bestPosition(game, (game.pots[0]?.winners ?? []).filter((seat) => dealt.includes(seat)))
}

/**
 * The seat that deals the hand a showdown left standing: the winner, or — with
 * every winner gone — the best position among the seats still there.
 *
 * The right follows the seat, and a winner who gives the seat up loses it: with
 * every winner gone, the rest of the table deals in the same order rather than a
 * settled hand standing on the felt that nobody may clear.
 */
export function nextHandSeat(game: Game): number | null {
  const winner = winningSeat(game)
  if (winner !== null) return winner
  if (game.phase !== 'showdown' || !game.wentToShowdown) return null
  return bestPosition(game, game.players.map((player) => player.seat))
}

/** The best position among `seats`: the button first, then the seat before it, and so on. */
function bestPosition(game: Game, seats: number[]): number | null {
  const order = seatsAfter(game, game.button ?? -1).reverse()
  return order.find((seat) => seats.includes(seat)) ?? null
}

/**
 * Whether this player deals the first hand of the table by hand. A room with no
 * dealer has nobody to be the dealer, so that first hand is any seat's: the one
 * deal a seat holds besides the hand a showdown leaves standing, and the one hand
 * `dealsItself` never deals. A room with a dealer's first hand is its board's
 * (issue #252) — the same rule, pressed on the screen the dealer is looking at.
 */
export function startsFirstHand(game: Game, player: Player | null): boolean {
  return game.dealer === null && game.hand === 0 && player !== null
}

export function joinSeat(game: Game, seat: number, playerId: string | null): Outcome {
  if (!Number.isInteger(seat) || seat < 0 || seat >= game.seats) {
    return { ok: false, code: 'seat_out_of_range' }
  }
  if (playerAt(game, seat) !== null) return { ok: false, code: 'seat_taken' }
  const next = clone(game)
  next.players.push({
    seat,
    playerId,
    stack: next.startingStack,
    stackAtStart: next.startingStack,
    inHand: false,
    away: false,
    waitingForBigBlind: false,
    moveTo: null,
    hole: [],
    bet: 0,
    totalBet: 0,
    folded: false,
    allIn: false,
    acted: false,
    result: null,
    handCategory: null,
    value: null,
    left: false,
  })
  next.players.sort((a, b) => a.seat - b.seat)
  return { ok: true, game: next }
}

/** What asking to move to another seat did, or why it was refused. */
export type MoveResult =
  | { ok: true; game: Game; status: 'applied' | 'pending' }
  | { ok: false; code: ErrorCode }

/**
 * Ask to sit in another seat. The player keeps their stack and their account —
 * only the chair changes — and may ask at any time: nothing is running between
 * hands, so the move is made at once, and a hand in progress makes it wait for
 * the next deal. A seat somebody holds is refused; a seat another player has
 * only asked for is not, because a request is not a player sitting there, and the
 * deal settles which of the two requests the seat goes to.
 */
export function requestMove(game: Game, seat: number, target: number): MoveResult {
  const player = playerAt(game, seat)
  if (player === null) return { ok: false, code: 'not_seated' }
  if (!Number.isInteger(target) || target < 0 || target >= game.seats) {
    return { ok: false, code: 'seat_out_of_range' }
  }
  // The seat this player is in is held by them, so a move is to another chair.
  if (playerAt(game, target) !== null) return { ok: false, code: 'seat_taken' }
  // The open sequence is read by seat: who opened, who mucked and who is owed the
  // first look were all recorded before the move. A chair that changed underneath
  // it would hand one seat's cards to another's row, so the seats hold still
  // until the result is read.
  if (showdownRunning(game)) return { ok: false, code: 'wrong_phase' }

  const next = clone(game)
  if (next.phase === 'waiting' || next.phase === 'showdown') {
    reseat(next, seat, target)
    return { ok: true, game: next, status: 'applied' }
  }
  const mover = playerAt(next, seat) as Player
  mover.moveTo = target
  return { ok: true, game: next, status: 'pending' }
}

/**
 * Take back the seat this player asked for. Nothing had moved yet — the request
 * is made at the next deal — so there is nothing to undo but the request: the
 * hand in progress goes on in the seat they hold, and the next deal leaves them
 * there.
 *
 * A player with nothing waiting is answered the same way, because what a cancel
 * asks for is already true. It is not a refusal: the request is either waiting or
 * it is not, and there is no third answer a screen could do anything with.
 */
export function cancelMove(game: Game, seat: number): Outcome {
  if (playerAt(game, seat) === null) return { ok: false, code: 'not_seated' }
  const next = clone(game)
  const player = playerAt(next, seat) as Player
  player.moveTo = null
  return { ok: true, game: next }
}

/**
 * A player leaving the table of their own accord. Between hands the seat goes at
 * once; inside a hand the chips already committed cannot be handed back, so the
 * player is folded and their seat is kept until `settle` has paid the pots, which
 * is what leaves their chips in the pot and their cards out of the showdown.
 *
 * A seat nobody holds is a leave that already happened, so it is not refused.
 */
export function leaveSeat(game: Game, seat: number): Game {
  if (playerAt(game, seat) === null) return clone(game)
  const next = clone(game)
  const player = playerAt(next, seat) as Player

  const betweenHands = next.phase === 'waiting' || next.phase === 'showdown'
  if (betweenHands || !player.inHand) {
    next.players = next.players.filter((each) => each.seat !== seat)
    return next
  }

  player.left = true
  if (!player.folded) {
    player.folded = true
    player.result = { action: 'fold', amount: 0 }
    const live = next.players.filter((each) => each.inHand && !each.folded)
    if (live.length <= 1) settle(next, live)
    // The fold is this player's action, so the turn moves on from their seat —
    // and only from there: advancing from anywhere else would hand the turn to
    // the wrong side of the table.
    else if (next.toAct === seat) advance(next, seat)
  }
  return next
}

/**
 * Step away from the table, or come back to it. The seat is kept — this is a flag,
 * not a `leaveSeat` — and a hand dealt while the seat is away
 * is dealt without it, so the turn never comes round to a seat that is not at the
 * table.
 *
 * Only a player with no hand to play may step away. A hand in progress is not one
 * to fold somebody out of on their behalf: a folded seat has nothing left to wait
 * for, and an all-in seat has no decision to make, so those are free to go, and
 * the chips they already committed stay in the pot.
 *
 * Coming back is the flag and the wait for the big blind. The seat is in the ring
 * again at once, which is what brings the big blind round to it, and the deal
 * skips it until then.
 */
export function setAway(game: Game, seat: number, away: boolean): Outcome {
  const player = playerAt(game, seat)
  if (player === null) return { ok: false, code: 'not_seated' }
  if (player.away === away) return { ok: true, game: clone(game) }
  if (away && holdingHand(game, player)) return { ok: false, code: 'in_hand' }

  const next = clone(game)
  const target = playerAt(next, seat) as Player
  target.away = away
  if (!away) target.waitingForBigBlind = true
  return { ok: true, game: next }
}

/**
 * Buy back in after being cleaned out: the seat takes a fresh `startingStack` and
 * comes into the rotation the way a seat back from a step away does — in the ring
 * at once, and dealt nothing until the big blind reaches it — so the buy-in lands
 * between hands rather than in the middle of one.
 *
 * A seat with chips on it has nothing to buy back, and a stack of nothing inside a
 * hand is an all-in the pot may still pay: neither is a seat to put chips on. The
 * phase is not the question here — a cleaned-out seat is dealt nothing while the
 * others play, and its player may take the choice at any point of that hand.
 */
export function reviveSeat(game: Game, seat: number): Outcome {
  const player = playerAt(game, seat)
  if (player === null) return { ok: false, code: 'not_seated' }
  if (player.stack > 0) return { ok: false, code: 'nothing_to_revive' }
  if (!bustedOut(game, player)) return { ok: false, code: 'in_hand' }

  const next = clone(game)
  const target = playerAt(next, seat) as Player
  target.stack = next.startingStack
  // The buy-in is not what the hand in progress did to this stack: measuring the
  // hand's `delta` from it keeps the result the seat is shown at zero.
  target.stackAtStart = next.startingStack
  target.waitingForBigBlind = true
  return { ok: true, game: next }
}

/**
 * Whether the hand in progress is this player's to play, so that stepping away
 * would cost them a hand nobody folded for them. Between hands there is no such
 * hand: the one on the table is settled.
 */
function holdingHand(game: Game, player: Player): boolean {
  if (game.phase === 'waiting' || game.phase === 'showdown') return false
  return player.inHand && !player.folded && !player.allIn
}

/**
 * Whether this seat has been cleaned out with nothing coming to it: no chips and
 * no hand in the pot that might pay it back. The deals go on without it — `ring`
 * in `startHand` reads the stack — and the seat sits there until its player
 * chooses between buying back in and giving it up.
 *
 * A stack of nothing inside a hand is an all-in, which is not this: the pot may
 * still return it.
 */
function bustedOut(game: Game, player: Player): boolean {
  if (game.phase === 'waiting' || game.phase === 'showdown') return player.stack === 0
  return player.stack === 0 && !player.inHand
}

/**
 * Everything a hand puts on the table and on the seats, put back: the board, the
 * pots, the cards each seat holds, what it bet and what it won. What a hand leaves
 * behind is the seat's stack, and that stays.
 *
 * Both ends of a hand read this — the deal that starts one (`startHand`) and the
 * room giving one up (`clearHand`) — so neither can forget a field the other
 * remembered.
 */
function resetHand(game: Game): void {
  game.community = []
  game.pots = []
  game.antePaid = 0
  game.awaitingReveal = false
  game.wentToShowdown = false
  game.riverAggressor = null
  game.showdown = null
  for (const player of game.players) {
    player.inHand = false
    player.stackAtStart = player.stack
    player.hole = []
    player.bet = 0
    player.totalBet = 0
    player.folded = false
    player.allIn = false
    player.acted = false
    player.result = null
    player.handCategory = null
    player.value = null
  }
}

/**
 * Deal a hand: make the moves that waited for it, move the button, post the
 * blinds, hand out two cards each and let the first player act. Returns the game
 * unchanged when there is nobody to deal to — the caller asks `canDeal` first.
 */
export function startHand(game: Game, random: Random = cryptoRandom): Game {
  if (!canDeal(game)) return clone(game)

  const next = clone(game)
  // The moves that waited for this deal are made before anything is read off the
  // seats: the button, the blinds and the order of the deal are all positions,
  // and a seat that changes afterwards would be read twice.
  makeMoves(next)
  next.hand += 1
  next.phase = 'preflop'
  next.deck = shuffle(createDeck(), random)
  next.currentBet = next.bigBlind
  next.lastRaise = next.bigBlind
  next.toAct = null
  resetHand(next)

  // The ring the button and the blinds walk: every seat with chips that has not
  // stepped away. A seat that has come back from a step away is in it before it
  // is dealt anything — walking it is what brings the big blind round to that
  // seat, which is the hand its wait ends on.
  const ring = next.players.filter((player) => player.stack > 0 && !player.away)
  const live = ring.map((player) => player.seat)
  // The first hand starts at the lowest seat; after that the button moves one
  // live seat each hand, so a player who busted does not hold it.
  next.button =
    next.hand === 1 ? live[0] : nextSeat(next, next.button ?? live[live.length - 1], live)

  // Heads-up the button is the small blind and acts first before the flop.
  const headsUp = live.length === 2
  const smallBlindSeat = headsUp ? next.button : nextSeat(next, next.button, live)
  const bigBlindSeat = nextSeat(next, smallBlindSeat, live)
  next.blinds = { small: smallBlindSeat, big: bigBlindSeat }

  // Who is dealt: the ring, less the seats waiting for the big blind — but the
  // seat the big blind lands on this hand is dealt, which is where that wait ends.
  // A ring that would deal to one player takes everybody: the button only moves
  // when a hand is dealt, so the big blind a seat is waiting for could never
  // arrive, and a table of two would be stuck waiting on itself.
  let dealt = ring.filter((player) => !player.waitingForBigBlind || player.seat === bigBlindSeat)
  if (dealt.length < MIN_PLAYERS) dealt = ring
  for (const player of dealt) {
    player.inHand = true
    player.waitingForBigBlind = false
  }

  for (let round = 0; round < 2; round += 1) {
    for (const seat of seatsAfter(next, next.button)) {
      const player = playerAt(next, seat)
      if (player !== null && player.inHand) player.hole.push(next.deck.pop() as Card)
    }
  }

  // The ante comes out of the big blind's stack before the blinds do, and it is
  // not a bet: it is in the pot, and the price to call is still the big blind.
  postAnte(next, bigBlindSeat, next.ante)
  postBlind(next, smallBlindSeat, next.smallBlind)
  postBlind(next, bigBlindSeat, next.bigBlind)

  // Preflop the action starts left of the big blind — which heads-up is the
  // button. `advance` also settles the hand when the blinds already put
  // everyone all-in.
  advance(next, bigBlindSeat)
  return next
}

/** Apply one player's action, validating the turn, the phase and the amount. */
export function act(
  game: Game,
  seat: number,
  action: { action: ActionType; amount?: number },
): Outcome {
  if (game.phase === 'waiting' || game.phase === 'showdown') {
    return { ok: false, code: 'wrong_phase' }
  }
  if (game.toAct !== seat) return { ok: false, code: 'not_your_turn' }
  const acting = playerAt(game, seat)
  // No seat in a running hand may be away any more (issue 134: stepping away is
  // refused while the seat holds a hand), so the `acting.away` half of this
  // guard is unreachable in practice. It stays because the engine must not
  // trust the caller to have kept the room's rule.
  if (acting === null || !acting.inHand || acting.folded || acting.allIn || acting.away) {
    return { ok: false, code: 'not_your_turn' }
  }

  const next = clone(game)
  const player = playerAt(next, seat) as Player
  const toCall = next.currentBet - player.bet
  const raisedFrom = next.currentBet

  switch (action.action) {
    case 'fold': {
      player.folded = true
      player.result = { action: 'fold', amount: 0 }
      break
    }
    case 'check': {
      if (toCall > 0) return { ok: false, code: 'cannot_check' }
      player.result = { action: 'check', amount: 0 }
      break
    }
    case 'call': {
      if (toCall <= 0) return { ok: false, code: 'nothing_to_call' }
      const paid = Math.min(toCall, player.stack)
      commit(player, paid)
      player.result = { action: 'call', amount: paid }
      break
    }
    case 'bet': {
      const amount = action.amount
      if (typeof amount !== 'number' || !Number.isInteger(amount)) {
        return { ok: false, code: 'invalid_amount' }
      }
      // The minimum is a full bet or a full raise: the big blind to open, the
      // last raise size once there is something to raise.
      const minimum = next.currentBet + next.lastRaise
      if (amount < minimum) return { ok: false, code: 'invalid_amount' }
      const paid = amount - player.bet
      if (paid > player.stack) return { ok: false, code: 'not_enough_chips' }
      commit(player, paid)
      player.result = { action: 'bet', amount }
      raiseTo(next, amount, raisedFrom)
      break
    }
    case 'allin': {
      const paid = player.stack
      if (paid <= 0) return { ok: false, code: 'invalid_amount' }
      commit(player, paid)
      player.result = { action: 'allin', amount: paid }
      // An all-in may be short of a full raise: it still moves the price to
      // call. `raiseTo` decides what it does to the size of the next raise.
      raiseTo(next, player.bet, raisedFrom)
      break
    }
    default:
      return { ok: false, code: 'invalid_action' }
  }

  player.acted = true
  // The seat that last moved the price on the river is the one the open sequence
  // offers the first look to. A call or a check does not move it, and an all-in
  // that is short of a raise does not raise the price it was called at.
  if (next.phase === 'river' && player.bet > raisedFrom) next.riverAggressor = seat
  advance(next, seat)
  return { ok: true, game: next }
}

/**
 * Open the street the betting just closed: the room's own move two seconds later,
 * and the dealer's if its `reveal` comes first. The cards come off the deck here
 * rather than when the betting closed, so a street the room has not opened cannot
 * be bet into and cannot reach a player's state early.
 */
export function revealStreet(game: Game): Outcome {
  if (!game.awaitingReveal) return { ok: false, code: 'nothing_to_reveal' }
  const next = clone(game)
  openStreet(next)
  // The hands that were all-in behind the closed street have no decision to make:
  // `advance` closes again for the next one, or settles when the river is done.
  advance(next, next.button ?? 0)
  return { ok: true, game: next }
}

/**
 * Whether this seat is still to open or muck the hand on the table. False once
 * the sequence is read, for a seat that folded or was not dealt in, and for the
 * seat itself once it has chosen.
 */
export function showdownUndecided(game: Game, seat: number): boolean {
  const open = game.showdown ?? null
  if (open === null || open.revealed) return false
  const player = playerAt(game, seat)
  if (player === null || !player.inHand || player.folded) return false
  return !open.opened.includes(seat) && !open.mucked.includes(seat)
}

/** Whether this seat gave the hand up unseen: the table is not owed its name. */
function muckedAt(open: ShowdownOpen | null, seat: number): boolean {
  return open !== null && open.mucked.includes(seat)
}

/** Whether every seat still in the hand has opened or mucked. */
export function showdownComplete(game: Game): boolean {
  return game.players.every((player) => !showdownUndecided(game, player.seat))
}

/**
 * Whether this seat may muck rather than show: an opened hand beats the one it
 * holds. A hand that is winning or tied may not be thrown away unseen — the table
 * is owed the best hand — and an all-in seat has no decision at all.
 */
export function mayMuck(game: Game, seat: number): boolean {
  const open = game.showdown ?? null
  if (open === null || !showdownUndecided(game, seat)) return false
  const player = playerAt(game, seat) as Player
  if (player.allIn || player.value === null) return false
  return game.players.some(
    (other) =>
      other.seat !== seat &&
      other.value !== null &&
      open.opened.includes(other.seat) &&
      compare(other.value, player.value as HandValue) > 0,
  )
}

/**
 * Turn this seat's hand up. A seat that has already chosen, is not in the hand or
 * is all-in has nothing to press: the all-in seats are opened by the room after
 * its own beat (`autoOpenAllIn`).
 */
export function openHand(game: Game, seat: number): Outcome {
  const open = game.showdown ?? null
  if (open === null || open.revealed) return { ok: false, code: 'nothing_to_open' }
  if (!showdownUndecided(game, seat)) return { ok: false, code: 'nothing_to_open' }
  if ((playerAt(game, seat) as Player).allIn) return { ok: false, code: 'nothing_to_open' }
  const next = clone(game)
  next.showdown = {
    ...(next.showdown as ShowdownOpen),
    opened: [...(next.showdown as ShowdownOpen).opened, seat],
  }
  return { ok: true, game: next }
}

/** Give this seat's hand up unseen, which only a losing hand to an opened one may do. */
export function muckHand(game: Game, seat: number): Outcome {
  if (!mayMuck(game, seat)) return { ok: false, code: 'cannot_muck' }
  const next = clone(game)
  next.showdown = {
    ...(next.showdown as ShowdownOpen),
    mucked: [...(next.showdown as ShowdownOpen).mucked, seat],
  }
  return { ok: true, game: next }
}

/**
 * Turn up every all-in seat still to show. An all-in seat has no decision to
 * make, so the room opens it on its own beat after the action ends; it may not
 * muck. Returns the game untouched when there is nobody to open.
 */
export function autoOpenAllIn(game: Game): Game {
  const open = game.showdown ?? null
  if (open === null || open.revealed) return game
  const seats = game.players
    .filter((player) => player.allIn && showdownUndecided(game, player.seat))
    .map((player) => player.seat)
  if (seats.length === 0) return game
  const next = clone(game)
  next.showdown = {
    ...(next.showdown as ShowdownOpen),
    opened: [...(next.showdown as ShowdownOpen).opened, ...seats],
  }
  return next
}

/** Read the result of the open sequence: the pots and the hands are public from here. */
export function revealShowdown(game: Game): Game {
  const open = game.showdown ?? null
  if (open === null || open.revealed) return game
  const next = clone(game)
  next.showdown = { ...(next.showdown as ShowdownOpen), revealed: true }
  return next
}

/**
 * What a seat is told about the open sequence, with the room's clock filled in.
 * The public part is who has opened and who has mucked; what this seat may do
 * about it is computed here, from its own hand against the hands already shown.
 * The result is not in this at all — `revealed` is the only word it has for it.
 */
export interface ShowdownView {
  /** The last action of the hand: the 1s wait to the button is measured from it. */
  since: number
  /** The moment the open button appears on the screens. */
  openAt: number
  /** The moment the last seat decided and the result's wait began, if it has. */
  resultSince: number | null
  /** The moment the result is read, or null while a seat is still to decide. */
  resultAt: number | null
  /** Which seats have turned their hand up. Public: the table watches them do it. */
  opened: boolean[]
  /** Which seats gave their hand up unseen. Public for the same reason. */
  mucked: boolean[]
  /** This seat is still to open or muck. */
  canOpen: boolean
  /** This seat is losing to a hand already opened, so it may muck instead. */
  canMuck: boolean
  /**
   * This seat is the one the room offers the first look to, and nobody has opened
   * yet. A hint for the screen: the badge comes down when the first hand does.
   */
  first: boolean
  /** The result has been read: the screen is the result, not the sequence. */
  revealed: boolean
}

/** The room's clock for the sequence: wall clock, because the alarm and the phone read it. */
export interface ShowdownClock {
  since: number
  openAt: number
  resultSince: number | null
  resultAt: number | null
}

/** What one player is told about the game: their own cards, and the board. */
export interface ClientState {
  roomId: string
  /**
   * The phase the screen is drawn for: the game's own, except for the wait this
   * seat is sent (`waitingForSeat`) — a room between hands, and a settled hand the
   * seat was not dealt into, whose result is not its to read. A room between hands
   * has no hand behind it (`clearHand`), so the wait the screen draws and the waits
   * the room has are one and the same.
   */
  phase: Phase
  seat: number | null
  /**
   * How many hands this room has dealt: zero until the first one is out. The one
   * fact a screen cannot read off `phase`, because a room that has played hands
   * and one that has not are both waiting for people between them.
   */
  hand: number
  /** How many seats this room has: the seat numbers this client may ask for. */
  seats: number
  /**
   * Which seats hold a player. The seats are the table's own furniture — who is
   * sitting in them reads from across it — and the seat map draws the empty ones
   * as an outline, so it is told the whole row, not only this seat.
   */
  taken: boolean[]
  /**
   * Whether this room is run by a dealer: the board is a screen of its own, and it
   * deals the room's first hand. A room with none leaves that deal to a seat and
   * draws the board on the phones instead. Who the dealer is stays out of this:
   * the players need the fact, not the id.
   */
  hasDealer: boolean
  /**
   * Whether this seat may deal the hand in front of it, or null when it may not.
   * Two hands are a seat's: the first of a room with no dealer, which any seat may
   * deal (issue #252's second round — a room with a dealer's first hand is the
   * board's), and the hand a showdown leaves standing, which is the winning
   * seat's and nobody else's (`nextHandSeat`). Opening a closed street is not on
   * any seat: the room opens it on its own beat. What this says is a public fact
   * — whether a hand may be dealt — so no seat learns anything the table hides.
   */
  dealer: { canDeal: boolean } | null
  holeCards: Card[]
  /**
   * The cards of the board that have been dealt so far, empty before the flop.
   * This is public information — the board sits on the table between the
   * players, where everyone can read it — so every seat gets the same list.
   * Hole cards stay the opposite: this function is the only producer of a
   * client state, and it reads one player, so nothing from another player's
   * hand can reach it.
   */
  community: Card[]
  stack: number
  /** Chips this player has committed in the current round. */
  bet: number
  /**
   * Chips in the middle of the table: the ante and every street whose betting has
   * closed, never a bet still in front of a seat — `settledPot` carries the rule.
   * The board is sent the same figure (`DealerState.settledPot`), because the
   * table has one pot and both screens show it (issue #290). Public — the pot is
   * what every seat can see and count — and a bet opened on a street is sized
   * against it, where half of it is the reference the commit line asks for.
   */
  pot: number
  /**
   * Chips to match in the current round, whatever this player has out already:
   * the price of a raise. Public too — everyone at the table is told what it
   * costs to stay in — and three times it is the reference a raise is sized from.
   */
  currentBet: number
  isTurn: boolean
  /**
   * Whose turn it is, for the word above the numbers: a table says "2番の番",
   * and the seats read it without the screen having to ask anybody.
   */
  toAct: number | null
  /** Chips this player still has to put in to call, capped at their stack. */
  callAmount: number
  /**
   * The smallest legal bet, as the total this player would have out this round —
   * which is what a `bet` carries on the wire, not the chips being added.
   */
  minBet: number
  smallBlind: number
  bigBlind: number
  /** The big blind's ante, shown beside the blinds. 0 when the table has none. */
  ante: number
  /**
   * The badge this seat wears this hand: the button, or the blind it posted.
   * Null between hands, and for a seat that is not in one.
   */
  post: 'button' | 'small' | 'big' | null
  actionResult: ActionResult | null
  /** The category of the hand this player turned over at the showdown; null before then. */
  handCategory: number | null
  /**
   * Whether the hand on the table was decided by turning the hands up and
   * reading them, rather than by everybody else folding. False between the deal
   * and the settle, and false for a hand a fold settled: only a showdown ever had
   * the cards to show, so this is what the result screen turns the seat's own up
   * on.
   */
  wentToShowdown: boolean
  /** What the hand in progress has done to this player's stack, signed. */
  delta: number
  /**
   * What the hand paid this seat: the pots it took, less the chips it still had in
   * front of it when the hand settled — the street the hand ended on never closed,
   * so those chips were never part of the pot the table watched (issue #252).
   * A bet that was called or raised over reads as a win; one the table folded to
   * comes back rather than counting as one. A seat the pots paid nothing — a fold,
   * or a showdown read in somebody else's favour — reads 0.
   *
   * A seat that was not dealt into the hand reads 0 too. The pots belong to the
   * seats that played for them, and a seat filled after the hand settled holds
   * nothing of it — the win is not its to be told (issue #260).
   */
  won: number
  /**
   * Whether this player has stepped away. The seat is held and the chips on it
   * are, and the hands dealt while the seat is away are dealt without it — so
   * there is no turn for them to take until they are back.
   */
  away: boolean
  /**
   * Come back to the seat, and the big blind has not reached it since: the seat is
   * in the rotation again and is dealt nothing until it posts one.
   */
  waitingForBigBlind: boolean
  /** Whether this player may step away now: not while they hold a hand to play. */
  canAway: boolean
  /**
   * Whether this seat has been cleaned out and is waiting on the one choice that
   * follows: buy back in, or give the seat up. The seat is held either way, and
   * the deals go on without it, so nothing is dealt here until the choice is made.
   */
  busted: boolean
  /**
   * The seat this player asked to move to, waiting for the next deal; null when
   * nothing is pending. The seat they are in stays theirs until then.
   */
  moveTo: number | null
  /**
   * The room's own wait to the next hand: `since` is the change it is measured
   * from and `at` the moment the room deals, both wall clock. Null when the next
   * hand is a person's to start — the seat that won the showdown — because there
   * is no alarm to deal one there. Its end is the very alarm the room deals on.
   */
  nextDeal: NextDeal | null
  /**
   * The open sequence of the hand on the table, with the room's clock in it; null
   * between hands, for a hand a fold settled, and once the room has no clock for
   * a sequence it left standing before this shape existed.
   *
   * While this is here and `revealed` is false, the result fields with it are
   * held back: `handCategory`, `won`, `delta` and the stack are the hand's own,
   * and sending them before the table has turned its cards up would read the
   * result off the wire. What is in it is public — who opened, who mucked — plus this
   * seat's own permission to muck, which is a comparison the room makes against
   * hands already shown.
   */
  showdown: ShowdownView | null
}

/**
 * Build the snapshot for one seat: their own cards, and the board as far as it
 * has been opened. Nothing from another player's hand can reach it — this
 * function is the only producer of a client state, and it reads one player.
 *
 * The board is here because it is the table's, not one player's: the cards lie
 * face up between the seats, every player reads the same ones, and the odds the
 * peek offers are computed from them. The pot and the price to call are here for
 * the same reason — chips in the middle and the amount to match are counted by
 * everybody — and they are what the screen sizes a carried bet against.
 * `dealerViewFor` is the board's snapshot: the same table read without a seat,
 * with every seat's chips and the street the room is waiting on.
 *
 * `nextDeal` is the room's own clock rather than the game's: the caller knows
 * when the last change was and how long the room waits, so it hands the two
 * numbers in and this function does not have to know them. They are the figure
 * the room's own alarm deals on, sent along so a phone is told the same clock.
 */
export function viewFor(
  game: Game,
  seat: number | null,
  nextDeal: NextDeal | null = null,
  clock: ShowdownClock | null = null,
): ClientState {
  const player = seat === null ? null : playerAt(game, seat)
  // A sequence with no clock was left standing before this shape existed, and the
  // room cannot run it: the result is read at once, as it was then.
  const open = game.showdown ?? null
  const held = open !== null && !open.revealed && clock !== null
  // A hand given up is not read out: its seat gave it back unseen, and the screen
  // says so rather than naming a 役 the table never saw.
  const mucked = muckedAt(open, seat ?? -1)
  // This seat is sent the wait rather than a hand (`waitingForSeat`): a room
  // between hands, or a settled hand it was not dealt into. The wait carries no
  // hand at all — a seat that did not play this one reads none of it (issue #260),
  // and a room that gave the hand up has none left (issue #291) — so the hand's own
  // numbers below are sent as an empty table's.
  const waiting = waitingForSeat(game, seat)
  // Two deals are a seat's, and no others: the first hand of a room with no
  // dealer (`startsFirstHand`), and the hand a showdown left standing, which is
  // the winning seat's (`nextHandSeat`). A room with a dealer deals its first hand
  // from its board, and the street the betting closed is the room's own move, so
  // a seat of that room holds neither (issue #252's second round). The deal waits
  // for the sequence to be read: a seat that could deal at once would take the
  // table past the cards it has not seen.
  //
  // The press is offered to the seat that holds it whatever can follow it: with a
  // hand to deal it deals one, and with nobody to deal to it is how the room is
  // told to give the settled hand up and go back to the wait (`clearHand`).
  const starting = startsFirstHand(game, player)
  const advancing = player !== null && nextHandSeat(game) === player.seat && !held
  const mayDeal = starting ? canDeal(game) : advancing
  const undecided = player !== null && showdownUndecided(game, player.seat)
  const canOpen = undecided && !(player as Player).allIn
  const showdown: ShowdownView | null =
    open === null || clock === null
      ? null
      : {
          since: clock.since,
          openAt: clock.openAt,
          resultSince: clock.resultSince,
          resultAt: clock.resultAt,
          opened: Array.from({ length: game.seats }, (_, index) => open.opened.includes(index)),
          mucked: Array.from({ length: game.seats }, (_, index) => open.mucked.includes(index)),
          canOpen,
          canMuck: canOpen && mayMuck(game, (player as Player).seat),
          first: player !== null && open.first === player.seat && open.opened.length === 0 && !open.revealed,
          revealed: open.revealed,
        }
  return {
    roomId: game.roomId,
    phase: waiting ? 'waiting' : game.phase,
    seat: player === null ? null : player.seat,
    hand: game.hand,
    seats: game.seats,
    taken: Array.from({ length: game.seats }, (_, index) => playerAt(game, index) !== null),
    hasDealer: game.dealer !== null,
    dealer: starting || advancing ? { canDeal: mayDeal } : null,
    holeCards: player === null || waiting ? [] : [...player.hole],
    community: waiting ? [] : [...game.community],
    // The stack the hand was dealt with until the sequence is read: the paid
    // stack is the result, and the result waits for the cards.
    stack: player === null ? 0 : held && !waiting ? player.stackAtStart : player.stack,
    bet: player === null || waiting ? 0 : player.bet,
    pot: waiting ? 0 : settledPot(game),
    currentBet: waiting ? 0 : game.currentBet,
    isTurn: !waiting && player !== null && game.toAct === player.seat,
    toAct: waiting ? null : game.toAct,
    callAmount:
      player === null || waiting
        ? 0
        : Math.min(Math.max(game.currentBet - player.bet, 0), player.stack),
    minBet:
      player === null || waiting
        ? 0
        : Math.min(game.currentBet + game.lastRaise, player.stack + player.bet),
    smallBlind: game.smallBlind,
    bigBlind: game.bigBlind,
    ante: game.ante,
    post:
      player === null || waiting || game.blinds === null
        ? null
        : game.button === player.seat
          ? 'button'
          : game.blinds.small === player.seat
            ? 'small'
            : game.blinds.big === player.seat
              ? 'big'
              : null,
    actionResult: player === null || waiting ? null : player.result,
    handCategory: player === null || waiting || held || mucked ? null : player.handCategory,
    wentToShowdown: !waiting && game.wentToShowdown,
    delta: player === null || waiting || held ? 0 : player.stack - player.stackAtStart,
    won: player === null || waiting || !player.inHand || held ? 0 : wonBy(game, player.seat),
    away: player === null ? false : player.away,
    waitingForBigBlind: player !== null && player.waitingForBigBlind,
    canAway: player !== null && !player.away && !holdingHand(game, player),
    busted: player !== null && !held && bustedOut(game, player),
    moveTo: player === null ? null : player.moveTo,
    nextDeal,
    showdown: waiting ? null : showdown,
  }
}

/**
 * What the dealer is told: the table as everybody can see it. The board is here
 * because the dealer's screen is the board, and only the cards that have been
 * opened are in it. No hole card reaches this either — a hand is named here only
 * once the showdown has read it.
 */
export interface DealerState {
  roomId: string
  /**
   * The phase the board is drawn for: the game's own. The board holds no seat and
   * reads the table for everybody, so it is not sent the one wait that is a seat's
   * own (`waitingForSeat`) — it shows the result until the room gives the hand up
   * (`clearHand`), and is back to the room's code and QR with the phones.
   */
  phase: Phase
  /** How many seats this room has: the ring is drawn from the seating chart. */
  seats: number
  hand: number
  button: number | null
  /** The board as far as it has been opened. */
  community: Card[]
  /**
   * The board cards the winning hand was made of, as indices into `community`:
   * those stand out of the row on this screen. Empty until a showdown reads a
   * hand — a pot won by folds was settled with nothing turned up, and the seat's
   * own two cards are not here to be turned up either, since this screen is not
   * sent a card that has not been shown.
   */
  used: number[]
  /** The street's betting has closed and it waits to be opened; the room opens it. */
  awaitingReveal: boolean
  /** Chips to match in the current round. */
  currentBet: number
  lastRaise: number
  /**
   * Chips in the pot as the board reads it: the ante and the chips of every street
   * whose betting has closed. A bet still being made is not in it, so the number
   * holds still while the table bets. A settled hand keeps the figure until the
   * showdown has turned the hands up, and goes to 0 there as the result is read —
   * `settledPot` has the rule. The phones are sent the same figure
   * (`ClientState.pot`): one pot, two screens (issue #290).
   */
  settledPot: number
  /** Filled in when the hand settles: what each pot was and who took it. */
  pots: Pot[]
  smallBlind: number
  bigBlind: number
  /**
   * Whether the table could be dealt another hand now: two players or more with
   * chips in front of them. A fact about the table rather than a press of its
   * own — the board's one press is the room's first hand (issue #252).
   */
  canDeal: boolean
  /**
   * The hand on the table was decided by comparing hands. The room leaves that
   * one standing for the winning seat (`nextHandSeat`) rather than dealing over
   * it, and deals a hand a fold settled itself.
   */
  wentToShowdown: boolean
  players: DealerSeat[]
}

export interface DealerSeat {
  seat: number
  stack: number
  /** Chips committed in the current betting round. */
  bet: number
  /** Chips committed in the hand in progress, less the ante, which is no bet. */
  totalBet: number
  inHand: boolean
  folded: boolean
  allIn: boolean
  result: ActionResult | null
  /** The category of the hand the seat turned up, as `game/hand` numbers them. */
  handCategory: number | null
}

/**
 * Which board cards the dealer's screen stands out of the row: the ones the
 * winning hand was made of.
 *
 * The hand is read here, where the engine holds the cards, so what leaves is the
 * board's own indices — never a card that has not been turned up. Every pot is
 * read in turn, so a split pot and an all-in's side pots both name a hand; and a
 * winner who has left the table is passed over for the next one, rather than
 * leaving the row flat at a showdown everybody watched.
 */
function usedByWinner(game: Game): number[] {
  if (!game.wentToShowdown) return []
  for (const pot of game.pots) {
    for (const seat of pot.winners) {
      const player = playerAt(game, seat)
      if (player !== null) return usedOnBoard(player.hole, game.community)
    }
  }
  return []
}

/** Build the snapshot for the dealer. See `DealerState`: the public table, and no hand. */
export function dealerViewFor(game: Game, clock: ShowdownClock | null = null): DealerState {
  // The sequence is not the board's to run, but it is the board's to keep quiet
  // about: every field a phone could read the result off is held until it is read.
  // A sequence with no clock cannot run, so the board reads the result at once —
  // the same rule `viewFor` follows.
  const open = game.showdown ?? null
  const held = open !== null && !open.revealed && clock !== null
  return {
    roomId: game.roomId,
    // The board reads the game's own phase: a room between hands is waiting, and
    // a hand on the table is one the board shows — a settled hand stays on it
    // until the room gives it up (`clearHand`), which is where the board and the
    // phones go back to the wait together.
    phase: game.phase,
    seats: game.seats,
    hand: game.hand,
    button: game.button,
    community: [...game.community],
    // The result is held back until the table has opened: a board that pointed
    // at the winning hand before anybody turned theirs up would read the hand
    // for every phone in the room.
    used: held ? [] : usedByWinner(game),
    awaitingReveal: game.awaitingReveal,
    currentBet: game.currentBet,
    lastRaise: game.lastRaise,
    pots: game.pots.map((pot) => ({
      ...pot,
      seats: [...pot.seats],
      winners: held ? [] : [...pot.winners],
    })),
    settledPot: settledPot(game),
    smallBlind: game.smallBlind,
    bigBlind: game.bigBlind,
    // The board does not deal past a hand the table has not read, and it is not
    // offered a press the room would refuse.
    canDeal: !held && canDeal(game),
    wentToShowdown: game.wentToShowdown,
    players: game.players.map((player) => ({
      seat: player.seat,
      stack: held ? player.stackAtStart : player.stack,
      bet: player.bet,
      totalBet: player.totalBet,
      inHand: player.inHand,
      folded: player.folded,
      allIn: player.allIn,
      result: player.result === null ? null : { ...player.result },
      // A hand given up is not named here either: the board reads the table, and
      // what the table saw was a seat that turned its cards over face down. The
      // seat's own snapshot has the same rule (`viewFor`).
      handCategory: held || muckedAt(open, player.seat) ? null : player.handCategory,
    })),
  }
}

function clone(game: Game): Game {
  return structuredClone(game)
}

/**
 * Put a player in another seat. The stack, the account and everything the hand
 * has done to them stay as they are: a move is a chair, not a seat taken — the
 * seat is neither emptied nor paid into, so nothing of `joinSeat` applies here.
 *
 * The players are read in seat order — the first button of a table and the walk
 * the blinds take are both read off that list — so the new chair is written into
 * it rather than left at the end of the array it was moved from.
 */
function reseat(game: Game, from: number, to: number): void {
  const player = playerAt(game, from)
  if (player === null) return
  player.seat = to
  player.moveTo = null
  game.players.sort((a, b) => a.seat - b.seat)
}

/**
 * Make the moves that asked for another seat during the hand just played, as one
 * step, and drop the requests that can no longer be kept.
 *
 * A request named a seat that was empty when it was made, and nothing holds a
 * seat for it meanwhile: somebody may have sat down there, or another player may
 * have asked for the same one. A seat taken is a move dropped, and a seat two
 * players asked for is theirs to neither — there is nothing in the request that
 * says which of them asked first, and picking by seat number would be a rule
 * nobody could read off the table.
 */
function makeMoves(game: Game): void {
  const movers = game.players.filter((player) => player.moveTo !== null)
  if (movers.length === 0) return
  const asked = new Map<number, number>()
  for (const mover of movers) {
    const target = mover.moveTo as number
    asked.set(target, (asked.get(target) ?? 0) + 1)
  }
  for (const mover of movers) {
    const target = mover.moveTo as number
    if (asked.get(target) === 1 && playerAt(game, target) === null) reseat(game, mover.seat, target)
    else mover.moveTo = null
  }
}

function postBlind(game: Game, seat: number, blind: number): void {
  const player = playerAt(game, seat)
  // The seat the blind falls on is in the ring but may be waiting for its own big
  // blind: that seat is not in this hand, so it posts nothing.
  if (player === null || !player.inHand) return
  commit(player, Math.min(blind, player.stack))
}

/**
 * The big blind's ante: chips into the pot without a bet beside them, which is
 * why it cannot go through `commit` — `bet` is what this round is matched
 * against, and the ante is not part of that.
 */
function postAnte(game: Game, seat: number, ante: number): void {
  const player = playerAt(game, seat)
  if (player === null || !player.inHand || ante <= 0) return
  const paid = Math.min(ante, player.stack)
  player.stack -= paid
  // Into the pot, not into `totalBet`: see `Game.antePaid` for what putting it
  // in the split costs the winner of every hand.
  game.antePaid += paid
  if (player.stack === 0) player.allIn = true
}

function commit(player: Player, paid: number): void {
  player.stack -= paid
  player.bet += paid
  player.totalBet += paid
  if (player.stack === 0) player.allIn = true
}

/**
 * Move the price to `amount` and make everyone else act again. Only a full
 * raise grows the minimum raise size, so a short all-in moves the price to call
 * without moving what the next raise has to be. A short all-in does reopen the
 * action here: strict rules keep a player who has already called from raising
 * again after one, and this simplification is deliberate — it leaves the round
 * as "act until everyone has matched", and it changes no chip a hand pays out.
 */
function raiseTo(game: Game, amount: number, raisedFrom: number): void {
  if (amount <= raisedFrom) return
  if (amount - raisedFrom >= game.lastRaise) game.lastRaise = amount - raisedFrom
  game.currentBet = amount
  for (const player of game.players) {
    if (player.inHand && !player.folded && !player.allIn) player.acted = false
  }
}

/**
 * Close streets until somebody has to act or the hand is over. A street where
 * nobody is left with chips behind is dealt out without betting.
 *
 * A room with a dealer stops at each close instead: the next street's cards wait
 * in the deck until the room opens them (`awaitingReveal`), so the street lands
 * on the felt a beat after the betting closed rather than in the same frame. The
 * room's timer takes that beat, and a dealer's `reveal` may open the street
 * sooner. A dealerless room has nothing to wait for and opens each street here.
 */
function advance(game: Game, from: number): void {
  for (;;) {
    const live = game.players.filter((player) => player.inHand && !player.folded)
    if (live.length <= 1) {
      settle(game, live)
      return
    }
    const seat = nextToAct(game, from)
    if (seat !== null) {
      game.toAct = seat
      return
    }
    if (game.phase === 'river') {
      settle(game, live)
      return
    }
    closeStreet(game)
    if (game.dealer !== null) return
    openStreet(game)
    from = game.button ?? 0
  }
}

/** The seat that has to act after `from`, or null when the street is complete. */
function nextToAct(game: Game, from: number): number | null {
  const live = game.players.filter((player) => player.inHand && !player.folded)
  const able = live.filter((player) => !player.allIn)
  // With one player holding chips behind there is nobody to bet against: the
  // street is over unless that player is still short of the call.
  if (able.length <= 1 && able.every((player) => player.bet >= game.currentBet)) return null

  for (const seat of seatsAfter(game, from)) {
    const player = playerAt(game, seat)
    if (player === null || !player.inHand || player.folded || player.allIn) continue
    if (!player.acted || player.bet < game.currentBet) return seat
  }
  return null
}

/** The betting round is over: every chip committed stays in the pot it is in. */
function closeStreet(game: Game): void {
  for (const player of game.players) {
    player.bet = 0
    player.acted = false
    player.result = null
  }
  game.currentBet = 0
  game.lastRaise = game.bigBlind
  game.toAct = null
  game.awaitingReveal = true
}

/** Deal the next street's cards and move the hand on to it. */
function openStreet(game: Game): void {
  const dealt = game.phase === 'preflop' ? 3 : 1
  for (let i = 0; i < dealt; i += 1) game.community.push(game.deck.pop() as Card)
  game.phase = game.phase === 'preflop' ? 'flop' : game.phase === 'flop' ? 'turn' : 'river'
  game.awaitingReveal = false
}

/** Pay out every pot and end the hand. `live` is the players who did not fold. */
function settle(game: Game, live: Player[]): void {
  game.toAct = null
  // A settled hand has no street left in the deck: the room opens whatever
  // `awaitingReveal` names, so a hand that is over must not say it is waiting.
  game.awaitingReveal = false
  const showdown = live.length > 1
  game.wentToShowdown = showdown
  if (showdown) {
    // An all-in run-out can end before the river; the rest of the board is
    // dealt so the hands can be read.
    while (game.community.length < 5) game.community.push(game.deck.pop() as Card)
  }

  const values = new Map<number, HandValue>()
  if (showdown) {
    const board = game.community
    for (const player of live) values.set(player.seat, evaluate([...player.hole, ...board]))
  }

  game.pots = buildPots(game.players)
  // The ante is nobody's bet, so it is not one of the levels the pots are cut
  // by: it is added to the main pot, and everybody dealt in may win it. That
  // last part is not a formality — a stack as short as the ante is paid before
  // the blinds, holds no bet at any level, and would otherwise stand in no pot
  // and lose the chips it went all-in with.
  if (game.antePaid > 0) {
    if (game.pots.length === 0) game.pots.push({ amount: 0, seats: [], winners: [] })
    const main = game.pots[0]
    main.amount += game.antePaid
    for (const player of game.players) {
      if (player.inHand && !main.seats.includes(player.seat)) main.seats.push(player.seat)
    }
  }
  for (const pot of game.pots) {
    const contenders = pot.seats.filter((seat) => live.some((player) => player.seat === seat))
    // A pot nobody who stayed in reached could only come from a folded player's
    // chips; they go to whoever is left rather than nowhere.
    const eligible = contenders.length > 0 ? contenders : live.map((player) => player.seat)
    award(game, pot, showdown ? bestSeats(eligible, values) : eligible.slice(0, 1))
  }
  // Only the player themselves is told this, and only their own hand: what the
  // showdown screen shows is built here, where the cards were read. The value
  // itself stays here — the open sequence reads it to decide who may muck.
  for (const player of game.players) {
    const value = values.get(player.seat)
    player.handCategory = value === undefined ? null : value.category
    player.value = value ?? null
  }
  // The pots are paid, so a player who left mid-hand is gone from the table now.
  // Their chips are already in `pots` — that is why the seat outlived the leave
  // — and the hand's statistics record the players still seated at the settle,
  // so a leaver's own row for this hand is not written.
  game.players = game.players.filter((player) => !player.left)
  game.phase = 'showdown'

  // A hand whose cards were compared has a sequence to run before its result is
  // read. The seat offered the first look is the river's aggressor while it is
  // still in the hand, and the best position when the river had none — an all-in
  // run-out never bet on it, and a checked-around river has no aggressor either.
  if (showdown) {
    const liveSeats = game.players.filter((player) => player.inHand && !player.folded).map((player) => player.seat)
    const first =
      game.riverAggressor !== null && liveSeats.includes(game.riverAggressor)
        ? game.riverAggressor
        : bestPosition(game, liveSeats)
    game.showdown = { opened: [], mucked: [], first, revealed: false }
  } else {
    game.showdown = null
  }
}

/** Split a hand's contributions into a main pot and one pot per all-in level. */
export function buildPots(players: readonly Player[]): Pot[] {
  const contributors = players.filter((player) => player.totalBet > 0)
  const levels = [...new Set(contributors.map((player) => player.totalBet))].sort((a, b) => a - b)
  const pots: Pot[] = []
  let previous = 0
  for (const level of levels) {
    const slice = level - previous
    const seats: number[] = []
    for (const player of contributors) {
      if (player.totalBet >= level) seats.push(player.seat)
    }
    pots.push({ amount: slice * seats.length, seats, winners: [] })
    previous = level
  }
  return pots
}

function bestSeats(seats: number[], values: Map<number, HandValue>): number[] {
  let best: HandValue | null = null
  let winners: number[] = []
  for (const seat of seats) {
    const value = values.get(seat)
    if (value === undefined) continue
    if (best === null || compare(value, best) > 0) {
      best = value
      winners = [seat]
    } else if (compare(value, best) === 0) {
      winners.push(seat)
    }
  }
  return winners
}

function award(game: Game, pot: Pot, winners: number[]): void {
  pot.winners = [...winners]
  for (const [seat, share] of sharesOf(game, pot)) {
    const player = playerAt(game, seat)
    if (player !== null) player.stack += share
  }
}

/**
 * What each winning seat is paid out of one pot: the pot split evenly, and a chip
 * that does not divide going to the first winner left of the button. A seat's
 * share is read here once, for the payout and for the result screen, so the number
 * a phone is told is the number that moved.
 */
function sharesOf(game: Game, pot: Pot): Map<number, number> {
  const shares = new Map<number, number>()
  if (pot.winners.length === 0) return shares
  const share = Math.floor(pot.amount / pot.winners.length)
  let remainder = pot.amount - share * pot.winners.length
  for (const seat of pot.winners) shares.set(seat, share)
  for (const seat of seatsAfter(game, game.button ?? -1)) {
    if (remainder <= 0) break
    if (!shares.has(seat)) continue
    shares.set(seat, (shares.get(seat) as number) + 1)
    remainder -= 1
  }
  return shares
}

/**
 * What the pots paid one seat: every pot it won a share of, the odd chip included,
 * less the chips it still had in front of it when the hand settled.
 *
 * The street a hand ends on never closes, so the chips each player has out there
 * are still theirs to come back — a raise the table folds to returns its own
 * chips, and a result that counted them read as a win the size of the bet. A hand
 * that reaches a showdown leaves them in front of the seats the same way, so they
 * are left out there too: what the number says is what came to this seat that was
 * not already its own bet.
 */
function wonBy(game: Game, seat: number): number {
  let paid = 0
  for (const pot of game.pots) paid += sharesOf(game, pot).get(seat) ?? 0
  const player = playerAt(game, seat)
  return Math.max(0, paid - (player === null ? 0 : player.bet))
}

/** Every occupied seat, clockwise from the one after `from`. */
function seatsAfter(game: Game, from: number): number[] {
  const order: number[] = []
  for (let step = 1; step <= MAX_SEATS; step += 1) {
    const seat = (from + step + MAX_SEATS) % MAX_SEATS
    if (game.players.some((player) => player.seat === seat)) order.push(seat)
  }
  return order
}

/** The first seat among `seats` clockwise from `from`. */
function nextSeat(game: Game, from: number, seats: number[]): number {
  const found = seatsAfter(game, from).find((seat) => seats.includes(seat))
  if (found === undefined) throw new Error(`no seat after ${from}`)
  return found
}
