import { playerAt, type ActionType, type Game } from './engine'

/**
 * What one hand did for each player dealt into it: the rows the `hand_players`
 * table holds and the statistics screen counts. The input is a settled game plus
 * the room's own record of what each player did, because the engine keeps no
 * history — `Player.result` is cleared every time a street opens.
 */

/** The streets a player can act on, in the order a hand plays them. */
export type Street = 'preflop' | 'flop' | 'turn' | 'river'

/** One action, as the room logs it while the hand runs. */
export interface LoggedAction {
  seat: number
  /** The street the action was taken on. */
  street: Street
  action: ActionType
  /** Chips the action put into the pot: 0 for a check or a fold. */
  amount: number
  /** Whether the action raised the price to call. */
  raised: boolean
}

/** How many of each action one player took on one street. A fold is not an action. */
export interface ActionCounts {
  check: number
  call: number
  bet: number
  allin: number
}

export type StreetActions = Record<Street, ActionCounts>

export type Position = 'btn' | 'sb' | 'bb' | 'co' | 'mp' | 'ep'

/** One row of `hand_players`. */
export interface HandPlayerRow {
  roomId: string
  handNo: number
  playedAt: number
  userId: string
  seat: number
  position: Position
  vpip: boolean
  pfr: boolean
  threeBet: boolean
  /**
   * Whether the preflop price was already raised when this player acted. A 3-bet
   * is only a 3-bet against a raise, so the row records the chance to make one
   * and not just the act.
   */
  threeBetOpportunity: boolean
  stealAttempt: boolean
  /**
   * Whether it was folded to this player in a stealing position. Same reason as
   * the 3-bet: "attempted to steal" divided by every hand played is not a steal
   * rate.
   */
  stealOpportunity: boolean
  sawFlop: boolean
  foldedOn: Street | null
  /**
   * The last street the hand dealt. A fold can only be taken on a street that
   * reached the player, so the turn and river fold rates are taken over the
   * hands those streets reached — a hand that ended on the flop puts nobody
   * into their denominators, winner or not.
   */
  lastStreet: Street
  wentShowdown: boolean
  wonShowdown: boolean
  wonHand: boolean
  chipsWon: number
  actions: StreetActions
  /** The blinds of the room the hand was played in, as `"10/20"`. */
  blinds: string
}

/**
 * How often out of how many chances. The API answers with both and lets the
 * screen divide, so a card can show the sample behind a percentage and nothing
 * ever divides by zero.
 */
export interface Ratio {
  numerator: number
  denominator: number
}

/** The ten statistics `hand_players` adds up to, as `GET /api/stats` returns them. */
export interface PlayerStats {
  hands: number
  vpip: Ratio
  pfr: Ratio
  ats: Ratio
  threeBet: Ratio
  wtsd: Ratio
  wsd: Ratio
  wwsf: Ratio
  folds: { flop: Ratio; turn: Ratio; river: Ratio }
  aggression: Ratio
  won: Ratio
}

/**
 * How a guest's identity reads: a guest's hand belongs to nobody's statistics.
 * The id itself is made in `worker/auth/token.ts` (`isGuest`), which this module
 * cannot import without taking the Worker's runtime into the poker rules —
 * `test/hand-players.test.ts` is what holds the two spellings together.
 */
const GUEST = 'guest:'

/**
 * The log entry for an action `act` accepted. Both games are needed: an action
 * that closes a street takes `Player.result` with it, so the settled game no
 * longer says what was done — only the price it left behind.
 */
export function loggedAction(
  before: Game,
  after: Game,
  seat: number,
  action: ActionType,
): LoggedAction {
  const was = playerAt(before, seat)
  const amount = (playerAt(after, seat)?.totalBet ?? 0) - (was?.totalBet ?? 0)
  return {
    seat,
    // `act` refuses a game that is not in a betting street, so a game it accepted
    // an action on has one.
    street: before.phase as Street,
    action,
    amount,
    // Chips beyond what a call would have cost. Read from `before`, because a
    // raise that closes a street leaves `currentBet` back at 0 in the settled game.
    raised: amount > before.currentBet - (was?.bet ?? 0),
  }
}

/**
 * One row per player dealt in who has an account. `game` must be a settled hand
 * (its phase is `showdown`); `log` is that hand's actions, in order.
 */
export function extractHandPlayers(
  game: Game,
  log: readonly LoggedAction[],
  playedAt: number,
): HandPlayerRow[] {
  const dealtIn = game.players.filter((player) => player.inHand)
  const positions = positionsOf(
    game,
    dealtIn.map((player) => player.seat),
  )

  const counts = new Map<number, StreetActions>()
  const foldedOn = new Map<number, Street>()
  for (const player of dealtIn) counts.set(player.seat, emptyActions())
  for (const entry of log) {
    if (entry.action === 'fold') {
      foldedOn.set(entry.seat, entry.street)
      continue
    }
    const perStreet = counts.get(entry.seat)
    if (perStreet !== undefined) perStreet[entry.street][entry.action] += 1
  }

  const preflop = preflopFacts(log, positions)
  // The engine settles a hand as a showdown exactly when a second player is still
  // in, so a lone survivor won it on a fold and never showed anything down.
  const showdown = dealtIn.filter((player) => !foldedOn.has(player.seat)).length > 1
  // Seeing a flop means still being in when one was dealt: a hand won on a fold
  // ends before that, and counting it would put a hand nobody played a flop in
  // into the denominators of the flop and showdown statistics.
  const flopDealt = game.community.length >= 3
  // How far the hand dealt: 0 is preflop, 3 flop, 4 turn and 5 river.
  const lastStreet: Street =
    game.community.length >= 5
      ? 'river'
      : game.community.length === 4
        ? 'turn'
        : game.community.length >= 3
          ? 'flop'
          : 'preflop'

  const rows: HandPlayerRow[] = []
  for (const player of dealtIn) {
    const userId = player.playerId
    if (userId === null || userId.startsWith(GUEST)) continue

    const folded = foldedOn.get(player.seat) ?? null
    const facts = preflop.get(player.seat) ?? NO_FACTS
    const delta = player.stack - player.stackAtStart
    const wentShowdown = showdown && folded === null
    rows.push({
      roomId: game.roomId,
      handNo: game.hand,
      playedAt,
      userId,
      seat: player.seat,
      position: positions.get(player.seat) as Position,
      vpip: facts.vpip,
      pfr: facts.pfr,
      threeBet: facts.threeBet,
      threeBetOpportunity: facts.threeBetOpportunity,
      stealAttempt: facts.stealAttempt,
      stealOpportunity: facts.stealOpportunity,
      sawFlop: folded !== 'preflop' && flopDealt,
      foldedOn: folded,
      lastStreet,
      wentShowdown,
      wonShowdown: wentShowdown && delta > 0,
      wonHand: delta > 0,
      chipsWon: delta,
      actions: counts.get(player.seat) as StreetActions,
      blinds: `${game.smallBlind}/${game.bigBlind}`,
    })
  }
  return rows
}

interface PreflopFacts {
  vpip: boolean
  pfr: boolean
  threeBet: boolean
  threeBetOpportunity: boolean
  stealAttempt: boolean
  stealOpportunity: boolean
}

const NO_FACTS: PreflopFacts = {
  vpip: false,
  pfr: false,
  threeBet: false,
  threeBetOpportunity: false,
  stealAttempt: false,
  stealOpportunity: false,
}

/**
 * What each player's preflop actions add up to, read in the order they happened:
 * a 3-bet is a raise over a raise, and a steal is a raise with nobody in front of
 * it. A raise is any action that moved the price — a `bet`, or an all-in too big
 * to be a call — because the screen sends a jam as `allin` and not as a `bet`.
 *
 * The chances are read off the same walk. A steal belongs to the first action:
 * either it was folded round to a stealing position or it was not. A 3-bet
 * belongs to every action with somebody else's raise standing, because a player
 * whose first action was an open can be raised into and re-raise over it — the
 * raise they answer is not always the first thing they meet.
 */
function preflopFacts(
  log: readonly LoggedAction[],
  positions: ReadonlyMap<number, Position>,
): Map<number, PreflopFacts> {
  const facts = new Map<number, PreflopFacts>()
  let raised = false
  let foldedBefore = true
  for (const entry of log) {
    if (entry.street !== 'preflop') continue
    const first = !facts.has(entry.seat)
    const fact = facts.get(entry.seat) ?? { ...NO_FACTS }
    if (first) {
      const position = positions.get(entry.seat)
      fact.stealOpportunity =
        foldedBefore && (position === 'co' || position === 'btn' || position === 'sb')
    }
    if (raised) fact.threeBetOpportunity = true
    if (entry.action === 'call' || entry.action === 'bet' || entry.action === 'allin') {
      fact.vpip = true
    }
    if (entry.raised) {
      fact.pfr = true
      if (raised) fact.threeBet = true
      const position = positions.get(entry.seat)
      if (foldedBefore && (position === 'co' || position === 'btn' || position === 'sb')) {
        fact.stealAttempt = true
      }
      raised = true
    }
    if (entry.action !== 'fold') foldedBefore = false
    facts.set(entry.seat, fact)
  }
  return facts
}

function emptyActions(): StreetActions {
  return {
    preflop: { check: 0, call: 0, bet: 0, allin: 0 },
    flop: { check: 0, call: 0, bet: 0, allin: 0 },
    turn: { check: 0, call: 0, bet: 0, allin: 0 },
    river: { check: 0, call: 0, bet: 0, allin: 0 },
  }
}

/**
 * What each seat dealt into the hand is called on it. The blind seats are the
 * engine's own — a hand can be dealt with its button on a seat that is waiting for
 * the big blind, so counting seats from the button would name the wrong seat the
 * blind it did not post — and the button is the seat the engine dealt from.
 *
 * The rest are read clockwise from the big blind, which is always dealt: the seat
 * just before the button is the cut-off, the one before that the middle, and the
 * earlier ones are early position. Heads-up the button is the small blind and is
 * named that rather than both.
 */
function positionsOf(game: Game, seats: readonly number[]): Map<number, Position> {
  const positions = new Map<number, Position>()
  const blinds = game.blinds
  if (blinds === null) return positions
  if (seats.includes(blinds.big)) positions.set(blinds.big, 'bb')
  if (seats.includes(blinds.small)) positions.set(blinds.small, 'sb')
  if (game.button !== null && game.button !== blinds.small && seats.includes(game.button)) {
    positions.set(game.button, 'btn')
  }

  // Everything the walk from the big blind passes before it comes back round, less
  // the seats the blinds and the button have already named.
  const between: number[] = []
  for (let step = 1; step < game.seats; step += 1) {
    const seat = (blinds.big + step) % game.seats
    if (seats.includes(seat) && !positions.has(seat)) between.push(seat)
  }
  between.forEach((seat, index) => {
    const beforeButton = between.length - 1 - index
    positions.set(seat, beforeButton === 0 ? 'co' : beforeButton === 1 ? 'mp' : 'ep')
  })
  return positions
}
