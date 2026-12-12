import { describe, expect, it } from 'vitest'
import {
  act,
  createGame,
  joinSeat,
  playerAt,
  setAway,
  startHand,
  type ActionType,
  type Game,
} from './engine'
import { extractHandPlayers, loggedAction, type HandPlayerRow, type LoggedAction } from './stats'
import { lowRandom, parseCards } from './testing'

const NOW = 1_700_000_000_000

/** Seats in order, each holding the identity the room would have put there. */
function table(playerIds: (string | null)[], stacks?: number[]): Game {
  let game = createGame({ roomId: 'room' })
  for (const [seat, playerId] of playerIds.entries()) {
    const joined = joinSeat(game, seat, playerId)
    if (!joined.ok) throw new Error(`seat ${seat}: ${joined.code}`)
    game = joined.game
    if (stacks !== undefined) game.players[seat].stack = stacks[seat]
  }
  return game
}

/** A hand in progress, with the log the room keeps of it. */
interface Hand {
  game: Game
  log: LoggedAction[]
}

function deal(game: Game): Hand {
  return { game: startHand(game, lowRandom), log: [] }
}

/** Take an action the way the room does: through the rules, logging what they accepted. */
function play(hand: Hand, seat: number, action: { action: ActionType; amount?: number }): Hand {
  const outcome = act(hand.game, seat, action)
  if (!outcome.ok) throw new Error(`seat ${seat} ${action.action}: ${outcome.code}`)
  hand.log.push(loggedAction(hand.game, outcome.game, seat, action.action))
  hand.game = outcome.game
  return hand
}

/** Deal the flop, turn and river, so a showdown has a hand to read. */
function fixCards(hand: Hand, holes: string[], board: string): void {
  for (const [seat, hole] of holes.entries()) {
    const player = playerAt(hand.game, seat)
    if (player !== null) player.hole = parseCards(hole)
  }
  hand.game.deck = parseCards(board)
}

/** End the hand by folding every seat still to act until one is left in it. */
function foldRound(hand: Hand): void {
  for (let guard = 0; guard < 8 && hand.game.phase !== 'showdown'; guard += 1) {
    const seat = hand.game.toAct
    if (seat === null) throw new Error('nobody to act')
    play(hand, seat, { action: 'fold' })
  }
}

/** Step away from the seat, or come back to it, on a table that allows it. */
function away(game: Game, seat: number, steppedAway: boolean): Game {
  const outcome = setAway(game, seat, steppedAway)
  if (!outcome.ok) throw new Error(`seat ${seat} away ${steppedAway}: ${outcome.code}`)
  return outcome.game
}

function row(rows: HandPlayerRow[], seat: number): HandPlayerRow {
  const found = rows.find((candidate) => candidate.seat === seat)
  if (found === undefined) throw new Error(`no row for seat ${seat}`)
  return found
}

describe('a hand that ends before the flop', () => {
  it('is won by the big blind, and nobody is credited with seeing a flop', () => {
    const hand = deal(table(['alice', 'bob', 'carol']))
    // Three-handed the button acts first, then the blinds.
    play(hand, 0, { action: 'fold' })
    play(hand, 1, { action: 'fold' })
    expect(hand.game.phase).toBe('showdown')

    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(rows.map((entry) => [entry.seat, entry.position])).toEqual([
      [0, 'btn'],
      [1, 'sb'],
      [2, 'bb'],
    ])

    // The big blind collected the small blind and was never at a showdown.
    expect(row(rows, 2)).toMatchObject({
      roomId: 'room',
      handNo: 1,
      playedAt: NOW,
      userId: 'carol',
      sawFlop: false,
      foldedOn: null,
      // The hand ended before the flop: the turn and river rates have nothing
      // from it to be taken over.
      lastStreet: 'preflop',
      wentShowdown: false,
      wonShowdown: false,
      wonHand: true,
      chipsWon: 10,
      blinds: '10/20',
    })
    expect(row(rows, 0)).toMatchObject({ foldedOn: 'preflop', sawFlop: false, chipsWon: 0 })
    expect(row(rows, 1)).toMatchObject({ foldedOn: 'preflop', chipsWon: -10 })
    // A fold is not an action, and the big blind never took one.
    expect(row(rows, 2).actions).toEqual({
      preflop: { check: 0, call: 0, bet: 0, allin: 0 },
      flop: { check: 0, call: 0, bet: 0, allin: 0 },
      turn: { check: 0, call: 0, bet: 0, allin: 0 },
      river: { check: 0, call: 0, bet: 0, allin: 0 },
    })
  })
})

describe('a hand that reaches a showdown', () => {
  it('counts a call as VPIP and a check as nothing, street by street', () => {
    const hand = deal(table(['alice', 'bob', 'carol']))
    fixCards(hand, ['As Ad', 'Ks Kd', '7h 2c'], '8s 3h 5d 9c Ah')

    play(hand, 0, { action: 'call' })
    play(hand, 1, { action: 'call' })
    play(hand, 2, { action: 'check' })
    for (let street = 0; street < 3; street += 1) {
      play(hand, 1, { action: 'check' })
      play(hand, 2, { action: 'check' })
      play(hand, 0, { action: 'check' })
    }
    expect(hand.game.phase).toBe('showdown')
    expect(hand.game.community).toHaveLength(5)

    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(row(rows, 0)).toMatchObject({
      userId: 'alice',
      position: 'btn',
      lastStreet: 'river',
      vpip: true,
      pfr: false,
      stealAttempt: false,
      sawFlop: true,
      foldedOn: null,
      wentShowdown: true,
      wonShowdown: true,
      wonHand: true,
      chipsWon: 40,
    })
    expect(row(rows, 0).actions).toEqual({
      preflop: { check: 0, call: 1, bet: 0, allin: 0 },
      flop: { check: 1, call: 0, bet: 0, allin: 0 },
      turn: { check: 1, call: 0, bet: 0, allin: 0 },
      river: { check: 1, call: 0, bet: 0, allin: 0 },
    })
    // The small blind completed — chips beyond the blind, so VPIP — and lost.
    expect(row(rows, 1)).toMatchObject({
      vpip: true,
      pfr: false,
      sawFlop: true,
      wentShowdown: true,
      wonShowdown: false,
      wonHand: false,
      chipsWon: -20,
    })
    // The big blind checked its option on every street it was dealt into.
    expect(row(rows, 2)).toMatchObject({
      vpip: false,
      pfr: false,
      sawFlop: true,
      wentShowdown: true,
      wonShowdown: false,
      chipsWon: -20,
    })
  })
})

describe('a hand that runs out with everyone all in', () => {
  it('settles as a showdown even though nobody acted after the flop was dealt', () => {
    const hand = deal(table(['alice', 'bob', 'carol'], [50, 50, 50]))
    fixCards(hand, ['Kh Kd', '7c 3s', 'Ah Ad'], '2h 5s 9d Ts Jc')

    play(hand, 0, { action: 'allin' })
    play(hand, 1, { action: 'allin' })
    play(hand, 2, { action: 'allin' })
    expect(hand.game.phase).toBe('showdown')
    expect(hand.game.community).toHaveLength(5)

    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(row(rows, 2)).toMatchObject({
      vpip: true,
      pfr: false,
      threeBet: false,
      sawFlop: true,
      wentShowdown: true,
      wonShowdown: true,
      wonHand: true,
      chipsWon: 100,
    })
    for (const seat of [0, 1]) {
      expect(row(rows, seat)).toMatchObject({
        vpip: true,
        wentShowdown: true,
        wonShowdown: false,
        sawFlop: true,
        chipsWon: -50,
      })
      expect(row(rows, seat).actions.preflop.allin).toBe(1)
    }
    // The button's jam was the hand's only raise; the other two all-ins were calls
    // of a price already set.
    expect(row(rows, 0)).toMatchObject({ pfr: true, threeBet: false, stealAttempt: true })
    expect(row(rows, 1)).toMatchObject({ pfr: false, threeBet: false, stealAttempt: false })
    // Every street after the flop was dealt, not bet.
    expect(row(rows, 0).actions.river).toEqual({ check: 0, call: 0, bet: 0, allin: 0 })
  })
})

describe('a hand with a 3-bet', () => {
  it('names the seats from the button and counts the raise over a raise', () => {
    const hand = deal(table(['alice', 'bob', 'carol', 'dave']))
    fixCards(hand, ['Qs Qd', '7h 3c', '6s 2d', '8c 5h'], '9c 4d Kh Ah 2s')

    // Four-handed: the cut-off opens, the button re-raises, the blinds fold, and
    // the cut-off calls.
    play(hand, 3, { action: 'bet', amount: 60 })
    play(hand, 0, { action: 'bet', amount: 180 })
    play(hand, 1, { action: 'fold' })
    play(hand, 2, { action: 'fold' })
    play(hand, 3, { action: 'call' })
    for (let street = 0; street < 3; street += 1) {
      play(hand, 3, { action: 'check' })
      play(hand, 0, { action: 'check' })
    }
    expect(hand.game.phase).toBe('showdown')

    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(row(rows, 3).position).toBe('co')
    expect(row(rows, 0).position).toBe('btn')
    // The first raise of a blind is a 2-bet; the button raised a raise.
    expect(row(rows, 3)).toMatchObject({ vpip: true, pfr: true, threeBet: false })
    expect(row(rows, 0)).toMatchObject({ vpip: true, pfr: true, threeBet: true })
    // An open from the cut-off with nobody in front of it is a steal attempt; a
    // re-raise over it is not.
    expect(row(rows, 3).stealAttempt).toBe(true)
    expect(row(rows, 0).stealAttempt).toBe(false)
    // The chances are the mirror of that, and a chance is a hand where a raise
    // was standing at any point the player acted: the cut-off met the button's
    // re-raise when it came back round and called it, so its hand is in the
    // denominator too — the column counts any raise over a raise, so the chance
    // has to as well.
    expect(row(rows, 3)).toMatchObject({ stealOpportunity: true, threeBetOpportunity: true })
    expect(row(rows, 0)).toMatchObject({ stealOpportunity: false, threeBetOpportunity: true })
    // The blinds were raised into, so they had a 3-bet to take and folded instead.
    expect(row(rows, 1)).toMatchObject({ threeBetOpportunity: true, threeBet: false })
    expect(row(rows, 2)).toMatchObject({ threeBetOpportunity: true, threeBet: false })
    expect(row(rows, 1)).toMatchObject({ foldedOn: 'preflop', sawFlop: false, chipsWon: -10 })
    expect(row(rows, 2)).toMatchObject({ foldedOn: 'preflop', sawFlop: false, chipsWon: -20 })
  })
})

describe('a 4-bet', () => {
  it('had a chance to re-raise even though its first action was an open', () => {
    const hand = deal(table(['alice', 'bob', 'carol', 'dave']))

    // Four-handed: the cut-off opens, the button re-raises, the blinds fold, and
    // the cut-off re-raises over that. The chance to 3-bet arrived after the
    // cut-off had already acted once, so a first-action-only chance would leave
    // this row with a 3-bet and no chance to have made one.
    play(hand, 3, { action: 'bet', amount: 60 })
    play(hand, 0, { action: 'bet', amount: 180 })
    play(hand, 1, { action: 'fold' })
    play(hand, 2, { action: 'fold' })
    play(hand, 3, { action: 'bet', amount: 540 })
    play(hand, 0, { action: 'fold' })
    expect(hand.game.phase).toBe('showdown')

    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(row(rows, 3)).toMatchObject({
      pfr: true,
      threeBet: true,
      threeBetOpportunity: true,
      stealAttempt: true,
    })
  })
})

describe('a heads-up hand', () => {
  it('gives the button the small blind, and its open counts as a steal', () => {
    const hand = deal(table(['alice', 'bob']))
    expect(hand.game.button).toBe(0)

    play(hand, 0, { action: 'bet', amount: 60 })
    play(hand, 1, { action: 'fold' })

    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(rows.map((entry) => entry.position)).toEqual(['sb', 'bb'])
    expect(row(rows, 0)).toMatchObject({
      vpip: true,
      pfr: true,
      threeBet: false,
      stealAttempt: true,
      // Heads-up the button is the small blind, and the open came with the big
      // blind still to act — so the chance was there and was taken.
      stealOpportunity: true,
      threeBetOpportunity: false,
      sawFlop: false,
      foldedOn: null,
      wentShowdown: false,
      wonHand: true,
      chipsWon: 20,
    })
    expect(row(rows, 1)).toMatchObject({ foldedOn: 'preflop', chipsWon: -20 })
  })
})

describe('a jam', () => {
  it('opens as a raise and a steal attempt when the price was still the blind', () => {
    const hand = deal(table(['alice', 'bob', 'carol']))
    play(hand, 0, { action: 'allin' })
    play(hand, 1, { action: 'fold' })
    play(hand, 2, { action: 'fold' })
    expect(hand.game.phase).toBe('showdown')

    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(row(rows, 0)).toMatchObject({
      position: 'btn',
      vpip: true,
      pfr: true,
      threeBet: false,
      stealAttempt: true,
      wonHand: true,
    })
  })

  it('is a 3-bet when it raises a raise', () => {
    const hand = deal(table(['alice', 'bob', 'carol', 'dave']))
    play(hand, 3, { action: 'bet', amount: 60 })
    play(hand, 0, { action: 'allin' })
    play(hand, 1, { action: 'fold' })
    play(hand, 2, { action: 'fold' })
    play(hand, 3, { action: 'fold' })
    expect(hand.game.phase).toBe('showdown')

    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(row(rows, 0)).toMatchObject({
      vpip: true,
      pfr: true,
      threeBet: true,
      stealAttempt: false,
    })
    expect(row(rows, 3)).toMatchObject({
      pfr: true,
      threeBet: false,
      stealAttempt: true,
      foldedOn: 'preflop',
    })
  })

  it('is still a raise when it closes the street it was made on', () => {
    // Heads-up with a short stack each: the button jams and the big blind jams
    // over it, which puts both all in and ends preflop inside the second raise.
    const hand = deal(table(['alice', 'bob'], [100, 200]))
    play(hand, 0, { action: 'allin' })
    play(hand, 1, { action: 'allin' })
    expect(hand.game.phase).toBe('showdown')

    expect(hand.log[1]).toMatchObject({ seat: 1, action: 'allin', raised: true })
    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(row(rows, 1)).toMatchObject({
      vpip: true,
      pfr: true,
      threeBet: true,
      stealAttempt: false,
      wentShowdown: true,
    })
    expect(row(rows, 0)).toMatchObject({
      vpip: true,
      pfr: true,
      threeBet: false,
      stealAttempt: true,
      wentShowdown: true,
    })
  })
})

describe('who gets a row', () => {
  it('leaves nothing for a guest, or for a seat no account is in', () => {
    const hand = deal(table(['alice', 'guest:9f2a', null]))
    play(hand, 0, { action: 'fold' })
    play(hand, 1, { action: 'fold' })
    expect(hand.game.phase).toBe('showdown')

    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(rows.map((entry) => entry.userId)).toEqual(['alice'])
  })
})

describe('a hand whose button is waiting for the big blind', () => {
  it('names the blinds from the seats that posted them', () => {
    // Seat 2 sits a hand out and comes back while the next deal is waiting: it is
    // in the ring the button walks, so the button reaches it, and it is dealt
    // nothing until the big blind does.
    const satOut = away(table(['alice', 'bob', 'carol', 'dave']), 2, true)
    let hand = deal(satOut)
    foldRound(hand)
    hand = deal(away(hand.game, 2, false))
    // The hand the returning seat sits out, then the one the button lands on it.
    expect(hand.game.blinds).toEqual({ small: 2, big: 3 })
    foldRound(hand)
    hand = deal(hand.game)
    expect(hand.game.button).toBe(2)
    expect(hand.game.blinds).toEqual({ small: 3, big: 0 })
    expect(hand.game.players.filter((player) => player.inHand).map((player) => player.seat)).toEqual([
      0, 1, 3,
    ])
    foldRound(hand)

    // Counting seats from the button would hand the button's own name to seat 0, so
    // the names come from the seats the chips came off.
    const rows = extractHandPlayers(hand.game, hand.log, NOW)
    expect(rows.map((entry) => [entry.seat, entry.position])).toEqual([
      [0, 'bb'],
      [1, 'co'],
      [3, 'sb'],
    ])
    // The names reach the statistics: the big blind pays the blind it is named for,
    // and the seat that posted the small blind is the one counted as such.
    // The names carry the chips: the seat named the small blind is the one that
    // paid it, and the hand went to the seat the names call the big blind.
    expect(row(rows, 3)).toMatchObject({ foldedOn: 'preflop', chipsWon: -10 })
    expect(row(rows, 0)).toMatchObject({ foldedOn: null, chipsWon: 10 })
    expect(rows.find((entry) => entry.seat === 2)).toBeUndefined()
  })
})
