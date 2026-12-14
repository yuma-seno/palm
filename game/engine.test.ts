import { describe, expect, it } from 'vitest'
import {
  act,
  clearHand,
  cancelMove,
  canDeal,
  createGame,
  dealerViewFor,
  dealsItself,
  DEFAULT_BIG_BLIND,
  DEFAULT_SMALL_BLIND,
  DEFAULT_STACK,
  joinSeat,
  leaveSeat,
  MAX_SEATS,
  nextHandSeat,
  playerAt,
  requestMove,
  revealShowdown,
  revealStreet,
  reviveSeat,
  setAway,
  startHand,
  startsFirstHand,
  viewFor,
  waitingForSeat,
  waitsForPeople,
  type ActionType,
  type ErrorCode,
  type Game,
} from './engine'
import { compare, evaluate } from './hand'
import { lowRandom, parseCards } from './testing'

function table(seats: number[], stacks?: number[]): Game {
  let game = createGame({ roomId: 'room' })
  for (const [index, seat] of seats.entries()) {
    const joined = joinSeat(game, seat, null)
    if (!joined.ok) throw new Error(`seat ${seat}: ${joined.code}`)
    game = joined.game
    if (stacks !== undefined) game.players[index].stack = stacks[index]
  }
  return game
}

/** A table with a dealer: the room's owner, who in this fixture takes no seat. */
function hosted(seats: number[]): Game {
  let game = createGame({ roomId: 'room', dealer: 'host' })
  for (const seat of seats) {
    const joined = joinSeat(game, seat, `player-${seat}`)
    if (!joined.ok) throw new Error(`seat ${seat}: ${joined.code}`)
    game = joined.game
  }
  return game
}

function play(game: Game, seat: number, action: { action: ActionType; amount?: number }): Game {
  const outcome = act(game, seat, action)
  if (!outcome.ok) throw new Error(`seat ${seat} ${action.action}: ${outcome.code}`)
  return outcome.game
}

/** The dealer's move, which has to be accepted for a hand to go on. */
function reveal(game: Game): Game {
  const outcome = revealStreet(game)
  if (!outcome.ok) throw new Error(`reveal: ${outcome.code}`)
  return outcome.game
}

/** Step away from the table, or come back to it, and hand back the answer. */
function stepAway(game: Game, seat: number, away: boolean): Game {
  const outcome = setAway(game, seat, away)
  if (!outcome.ok) throw new Error(`seat ${seat} away ${away}: ${outcome.code}`)
  return outcome.game
}

/** Ask for another seat: the game as the request leaves it, plus what it became. */
function moveTo(
  game: Game,
  seat: number,
  target: number,
): { game: Game; status: 'applied' | 'pending' } {
  const outcome = requestMove(game, seat, target)
  if (!outcome.ok) throw new Error(`seat ${seat} → ${target}: ${outcome.code}`)
  return { game: outcome.game, status: outcome.status }
}

/** Take back the seat a player asked for, and hand back the game it leaves. */
function takeBack(game: Game, seat: number): Game {
  const outcome = cancelMove(game, seat)
  if (!outcome.ok) throw new Error(`seat ${seat} take back: ${outcome.code}`)
  return outcome.game
}

function reject(
  game: Game,
  seat: number,
  action: { action: ActionType; amount?: number },
): ErrorCode {
  const outcome = act(game, seat, action)
  if (outcome.ok) throw new Error(`seat ${seat} ${action.action} was accepted`)
  return outcome.code
}

/** Chips still in the hand: in a stack, or committed to the pot. */
function chipsInPlay(game: Game): number {
  return game.players.reduce((sum, player) => sum + player.stack + player.totalBet, 0)
}

function chipsInStacks(game: Game): number {
  return game.players.reduce((sum, player) => sum + player.stack, 0)
}

describe('the table', () => {
  it('opens empty, with the default blinds and stack', () => {
    const game = createGame({ roomId: 'room' })
    expect(game.phase).toBe('waiting')
    expect(game.smallBlind).toBe(DEFAULT_SMALL_BLIND)
    expect(game.bigBlind).toBe(DEFAULT_BIG_BLIND)
    expect(game.startingStack).toBe(DEFAULT_STACK)
    expect(canDeal(game)).toBe(false)
  })

  it('refuses a seat that is taken or out of range', () => {
    const game = table([0])
    expect(joinSeat(game, 0, null)).toEqual({ ok: false, code: 'seat_taken' })
    expect(joinSeat(game, MAX_SEATS, null)).toEqual({ ok: false, code: 'seat_out_of_range' })
    expect(joinSeat(game, -1, null)).toEqual({ ok: false, code: 'seat_out_of_range' })
    expect(joinSeat(game, 1.5, null)).toEqual({ ok: false, code: 'seat_out_of_range' })
    expect(joinSeat(game, 8, null)).toMatchObject({ ok: true })
  })

  it('does not deal a player who sat down mid-hand', () => {
    let game = startHand(table([0, 1]), lowRandom)
    const joined = joinSeat(game, 2, null)
    if (!joined.ok) throw new Error(joined.code)
    game = joined.game
    expect(playerAt(game, 2)).toMatchObject({ inHand: false, hole: [], stack: DEFAULT_STACK })
  })

  it('needs two players with chips before dealing', () => {
    const alone = table([0])
    expect(canDeal(alone)).toBe(false)
    expect(canDeal(table([0, 1]))).toBe(true)
  })
})

describe('blinds and the button', () => {
  it('posts the blinds and gives the button the small blind heads-up', () => {
    const game = startHand(table([0, 1]), lowRandom)
    expect(game.phase).toBe('preflop')
    expect(game.button).toBe(0)
    expect(playerAt(game, 0)).toMatchObject({ bet: 10, stack: DEFAULT_STACK - 10 })
    expect(playerAt(game, 1)).toMatchObject({ bet: 20, stack: DEFAULT_STACK - 20 })
    expect(game.toAct).toBe(0)
    expect(playerAt(game, 0)!.hole).toHaveLength(2)
  })

  it('puts the blinds left of the button and lets the button act first three-handed', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    expect(game.button).toBe(0)
    expect(playerAt(game, 1)!.bet).toBe(10)
    expect(playerAt(game, 2)!.bet).toBe(20)
    expect(game.toAct).toBe(0)
  })

  it('gives the first move after the flop to the player left of the button', () => {
    let game = startHand(table([0, 1]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    expect(game.phase).toBe('flop')
    expect(game.community).toHaveLength(3)
    expect(game.toAct).toBe(1)
    expect(playerAt(game, 0)!.bet).toBe(0)
  })

  it('moves the button every hand and skips a seat that busted out', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    game = play(game, 0, { action: 'fold' })
    game = play(game, 1, { action: 'fold' })
    expect(game.phase).toBe('showdown')

    const second = startHand(game, lowRandom)
    expect(second.button).toBe(1)

    playerAt(game, 1)!.stack = 0
    const third = startHand(game, lowRandom)
    expect(third.button).toBe(2)
    expect(third.players.filter((player) => player.inHand).map((player) => player.seat)).toEqual([0, 2])
  })
})

describe('betting', () => {
  it('rejects an action that is not yours, not legal, or not in this phase', () => {
    const preflop = startHand(table([0, 1, 2]), lowRandom)
    expect(reject(preflop, 1, { action: 'call' })).toBe('not_your_turn')
    expect(reject(preflop, 0, { action: 'check' })).toBe('cannot_check')
    // The minimum raise is 40: the big blind plus a full raise.
    expect(reject(preflop, 0, { action: 'bet', amount: 20 })).toBe('invalid_amount')
    expect(reject(preflop, 0, { action: 'bet', amount: 41.5 })).toBe('invalid_amount')
    expect(reject(preflop, 0, { action: 'bet', amount: 5000 })).toBe('not_enough_chips')
    expect(reject(preflop, 0, { action: 'raise' as ActionType })).toBe('invalid_action')
    expect(reject(createGame({ roomId: 'room' }), 0, { action: 'call' })).toBe('wrong_phase')

    const called = play(preflop, 0, { action: 'call' })
    const smallBlindCalled = play(called, 1, { action: 'call' })
    expect(reject(smallBlindCalled, 2, { action: 'call' })).toBe('nothing_to_call')
  })

  it('leaves the state untouched when an action is refused', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    const before = JSON.stringify(game)
    reject(game, 2, { action: 'call' })
    expect(JSON.stringify(game)).toBe(before)
  })

  it('a raise gives the players behind a new decision', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    game = play(game, 0, { action: 'bet', amount: 40 })
    game = play(game, 1, { action: 'bet', amount: 100 })
    game = play(game, 2, { action: 'call' })
    // The big blind has to act again because the bet was raised over it.
    expect(game.toAct).toBe(0)
    expect(playerAt(game, 2)!.stack).toBe(DEFAULT_STACK - 100)
    game = play(game, 0, { action: 'call' })
    expect(game.phase).toBe('flop')
    expect(game.pots).toHaveLength(0)
    expect(chipsInPlay(game)).toBe(3 * DEFAULT_STACK)
    expect(chipsInStacks(game) + 300).toBe(3 * DEFAULT_STACK)
  })

  it('pays the pot to the last player when everyone else folds', () => {
    let game = startHand(table([0, 1]), lowRandom)
    game = play(game, 0, { action: 'fold' })
    expect(game.phase).toBe('showdown')
    // The hand ended on the fold: nobody's cards were read.
    expect(game.wentToShowdown).toBe(false)
    // The small blind's 10 and the big blind's own 20: the uncalled half of the
    // big blind is a pot of its own and comes back the same way.
    expect(game.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(30)
    expect(game.pots.flatMap((pot) => pot.winners)).toEqual([1, 1])
    expect(playerAt(game, 1)!.stack).toBe(DEFAULT_STACK + 10)
    expect(playerAt(game, 0)!.stack).toBe(DEFAULT_STACK - 10)
    expect(chipsInStacks(game)).toBe(2 * DEFAULT_STACK)
  })

  it('plays a hand from preflop through the showdown', () => {
    let game = startHand(table([0, 1, 2], [1000, 1000, 1000]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'call' })
    game = play(game, 2, { action: 'check' })

    for (const phase of ['flop', 'turn', 'river'] as const) {
      expect(game.phase).toBe(phase)
      for (const seat of [1, 2, 0]) game = play(game, seat, { action: 'check' })
    }

    expect(game.phase).toBe('showdown')
    expect(game.community).toHaveLength(5)
    expect(game.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(60)
    expect(chipsInStacks(game)).toBe(3000)
    expect(game.wentToShowdown).toBe(true)
  })
})

describe('all-in', () => {
  it('splits the pot into side pots when players are in for different amounts', () => {
    let game = startHand(table([0, 1, 2], [1000, 500, 200]), lowRandom)
    // Board and hands are set here so the payouts are arithmetic rather than luck.
    game.deck = parseCards('4c 3h 9s 7d 2c') // popped from the end: 2c 7d 9s 3h 4c
    playerAt(game, 0)!.hole = parseCards('Qh Qd')
    playerAt(game, 1)!.hole = parseCards('Kh Kd')
    playerAt(game, 2)!.hole = parseCards('Ah Ad')

    game = play(game, 0, { action: 'allin' })
    game = play(game, 1, { action: 'allin' })
    game = play(game, 2, { action: 'allin' })

    expect(game.phase).toBe('showdown')
    expect(game.community).toHaveLength(5)
    expect(game.pots.map((pot) => pot.amount)).toEqual([600, 600, 500])
    expect(game.pots.map((pot) => pot.seats)).toEqual([
      [0, 1, 2],
      [0, 1],
      [0],
    ])
    expect(game.pots.map((pot) => pot.winners)).toEqual([[2], [1], [0]])
    expect(playerAt(game, 0)!.stack).toBe(500)
    expect(playerAt(game, 1)!.stack).toBe(600)
    expect(playerAt(game, 2)!.stack).toBe(600)
    expect(chipsInStacks(game)).toBe(1700)
  })

  it('splits a tied pot and gives the odd chip to the first winner left of the button', () => {
    let game = createGame({ roomId: 'room', smallBlind: 5, bigBlind: 10 })
    for (const seat of [0, 1, 2]) {
      const joined = joinSeat(game, seat, null)
      if (!joined.ok) throw new Error(joined.code)
      game = joined.game
    }
    game = startHand(game, lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'fold' })
    // A royal flush on the board: the two players who stay in tie on it.
    game.deck = parseCards('Th Jh Qh Kh Ah') // popped from the end: Ah Kh Qh Jh Th
    game = play(game, 2, { action: 'check' })

    expect(game.community).toEqual(parseCards('Ah Kh Qh'))
    for (const phase of ['flop', 'turn', 'river'] as const) {
      expect(game.phase).toBe(phase)
      game = play(game, 2, { action: 'check' })
      game = play(game, 0, { action: 'check' })
    }

    expect(game.phase).toBe('showdown')
    expect(game.community).toEqual(parseCards('Ah Kh Qh Jh Th'))
    // 25 in the pot: 15 in the main pot split 7/8 and 10 in the side pot split 5/5.
    // The extra chip goes to seat 2, the first winner left of the button.
    expect(playerAt(game, 0)!.stack).toBe(DEFAULT_STACK - 10 + 12)
    expect(playerAt(game, 2)!.stack).toBe(DEFAULT_STACK - 10 + 13)
    expect(playerAt(game, 1)!.stack).toBe(DEFAULT_STACK - 5)
    expect(chipsInStacks(game)).toBe(3 * DEFAULT_STACK)
    // A tied pot leaves chips on more than one seat, so there is another hand to
    // deal: `canDeal` reads the stacks after the payout, not which hand won.
    expect(canDeal(game)).toBe(true)
  })
})

it('a room seats no more than the table it was created with', () => {
  let game = createGame({ roomId: 'room', seats: 2 })
  for (const seat of [0, 1]) {
    const joined = joinSeat(game, seat, null)
    if (!joined.ok) throw new Error(`seat ${seat}: ${joined.code}`)
    game = joined.game
  }
  const third = joinSeat(game, 2, null)
  expect(third.ok).toBe(false)
  if (!third.ok) expect(third.code).toBe('seat_out_of_range')
})

describe('the dealer', () => {
  it('closes the betting without dealing, and leaves the street to the dealer', () => {
    let game = startHand(hosted([0, 1]), lowRandom)
    expect(game.awaitingReveal).toBe(false)

    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })

    // Preflop is closed: the chips are in, nobody is to act, and the flop is
    // still in the deck until the dealer opens it.
    expect(game.phase).toBe('preflop')
    expect(game.awaitingReveal).toBe(true)
    expect(game.toAct).toBeNull()
    expect(game.community).toEqual([])
  })

  it('opens the flop, the turn and the river one at a time', () => {
    let game = play(play(startHand(hosted([0, 1]), lowRandom), 0, { action: 'call' }), 1, {
      action: 'check',
    })

    game = reveal(game)
    expect(game.phase).toBe('flop')
    expect(game.community).toHaveLength(3)
    expect(game.awaitingReveal).toBe(false)
    // The player left of the button acts first on a new street.
    expect(game.toAct).toBe(1)

    game = play(play(game, 1, { action: 'check' }), 0, { action: 'check' })
    expect(game.awaitingReveal).toBe(true)
    game = reveal(game)
    expect(game.phase).toBe('turn')
    expect(game.community).toHaveLength(4)

    game = play(play(game, 1, { action: 'check' }), 0, { action: 'check' })
    game = reveal(game)
    expect(game.phase).toBe('river')
    expect(game.community).toHaveLength(5)

    // The river settles on the betting that closes it, not on a fourth open.
    game = play(play(game, 1, { action: 'check' }), 0, { action: 'check' })
    expect(game.phase).toBe('showdown')
    expect(chipsInStacks(game)).toBe(2 * DEFAULT_STACK)
  })

  it('refuses to open a street the betting has not closed', () => {
    const game = startHand(hosted([0, 1]), lowRandom)
    expect(revealStreet(game)).toEqual({ ok: false, code: 'nothing_to_reveal' })

    // Nor a second time on the same street.
    const opened = reveal(play(play(game, 0, { action: 'call' }), 1, { action: 'check' }))
    expect(revealStreet(opened)).toEqual({ ok: false, code: 'nothing_to_reveal' })
  })

  it('runs an all-in board out one street for each open', () => {
    let game = play(play(startHand(hosted([0, 1]), lowRandom), 0, { action: 'allin' }), 1, {
      action: 'allin',
    })
    // Nobody has chips behind, so every street closes the moment it is dealt.
    expect(game.phase).toBe('preflop')
    expect(game.awaitingReveal).toBe(true)
    expect(game.community).toEqual([])

    const streets = [
      { phase: 'flop', cards: 3 },
      { phase: 'turn', cards: 4 },
      { phase: 'showdown', cards: 5 },
    ] as const
    for (const street of streets) {
      game = reveal(game)
      expect(game.phase).toBe(street.phase)
      expect(game.community).toHaveLength(street.cards)
    }
    // The showdown read the board the dealer opened, and paid the hand out.
    expect(chipsInStacks(game)).toBe(2 * DEFAULT_STACK)
  })

  it('leaves the board empty when the hand ends before a street is opened', () => {
    let game = startHand(hosted([0, 1]), lowRandom)
    game = play(game, 0, { action: 'fold' })
    expect(game.phase).toBe('showdown')
    expect(game.wentToShowdown).toBe(false)
    // Every card the players could see was one the dealer opened, and nobody
    // opened one: the felt stays bare at the showdown.
    expect(game.community).toEqual([])
  })

  it('records whether the hand was decided by comparing hands, and forgets it on the next deal', () => {
    // Preflop, the player behind folds: the hand is over without a showdown.
    const folded = play(startHand(hosted([0, 1]), lowRandom), 0, { action: 'fold' })
    expect(folded.wentToShowdown).toBe(false)

    // Both players stay in to the river, so the hands are read.
    let game = play(play(startHand(hosted([0, 1]), lowRandom), 0, { action: 'call' }), 1, {
      action: 'check',
    })
    // The betting closed, but no card has been turned over yet: nothing has been
    // compared.
    expect(game.wentToShowdown).toBe(false)
    for (const street of ['flop', 'turn', 'river'] as const) {
      game = reveal(game)
      expect(game.phase).toBe(street)
      game = play(play(game, 1, { action: 'check' }), 0, { action: 'check' })
    }
    expect(game.phase).toBe('showdown')
    expect(game.wentToShowdown).toBe(true)

    // The flag describes the hand just played, so the next one starts clear.
    expect(startHand(game, lowRandom).wentToShowdown).toBe(false)
  })

  it('seats the dealer at its own table, and still deals by hand', () => {
    const game = createGame({ roomId: 'room', dealer: 'host' })
    const joined = joinSeat(game, 0, 'host')
    if (!joined.ok) throw new Error(joined.code)
    expect(joined.game.players.map((player) => player.playerId)).toEqual(['host'])
    // Sitting down does not hand the room back its own deal: it is still the
    // dealer's, so the hand waits for that account rather than for a timer.
    expect(joined.game.dealer).toBe('host')
    expect(canDeal(joined.game)).toBe(false)

    const second = joinSeat(joined.game, 1, 'player')
    if (!second.ok) throw new Error(second.code)
    expect(canDeal(second.game)).toBe(true)
    expect(startHand(second.game, lowRandom).phase).toBe('preflop')

    // A room nobody owns seats whoever asks, including the identity that would
    // have been its dealer.
    const unowned = createGame({ roomId: 'room' })
    expect(joinSeat(unowned, 0, 'host')).toMatchObject({ ok: true })
  })

  it('deals and opens itself when the room has no dealer', () => {
    let game = play(startHand(table([0, 1]), lowRandom), 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    expect(game.phase).toBe('flop')
    expect(game.community).toHaveLength(3)
    expect(game.awaitingReveal).toBe(false)
  })

  it('makes a dealerless table one with no dealer to be, whoever created it', () => {
    // The account that asked for the room is named beside the mode, and is not
    // its dealer: the mode decides that, and `dealer` is the one fact the deal
    // and the streets branch on.
    const game = createGame({ roomId: 'room', mode: 'dealerless', dealer: 'host' })
    expect(game.dealer).toBeNull()

    // The creator still sits at its own table like anybody else.
    const host = joinSeat(game, 0, 'host')
    if (!host.ok) throw new Error(host.code)
    const player = joinSeat(host.game, 1, 'player-1')
    if (!player.ok) throw new Error(player.code)

    // With no dealer, nobody has to ask for the deal or for the next street: the
    // hand runs to its showdown on the players' own actions.
    let played = startHand(player.game, lowRandom)
    played = play(played, 0, { action: 'call' })
    played = play(played, 1, { action: 'check' })
    expect(played).toMatchObject({ phase: 'flop', awaitingReveal: false })
    for (const street of ['turn', 'river', 'showdown'] as const) {
      played = play(played, 1, { action: 'check' })
      played = play(played, 0, { action: 'check' })
      expect(played.phase).toBe(street)
    }
    // A dealer's table leaves the hand a showdown decided standing; this one has
    // nobody to wait for, so it is ready to deal again.
    expect(canDeal(played)).toBe(true)
  })
})

describe('leaving the table', () => {
  it('empties the seat of a player who leaves between hands', () => {
    const left = leaveSeat(table([0, 1]), 0)
    expect(playerAt(left, 0)).toBeNull()
    expect(playerAt(left, 1)).not.toBeNull()
    // One player is not a hand, so there is no deal to make after this one.
    expect(canDeal(left)).toBe(false)
  })

  it('leaves a seat nobody holds alone', () => {
    const game = table([0, 1])
    expect(leaveSeat(game, 4)).toEqual(game)
  })

  it('folds a player who leaves mid-hand and keeps their chips in the pot', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    // Three-handed the button posted the small blind, seat 2 the big blind and
    // seat 0 acts first: the small blind walking away leaves 10 behind.
    game = leaveSeat(game, 1)
    expect(playerAt(game, 1)).toMatchObject({ folded: true, left: true })
    // The seat outlives the leave because the chips in it cannot be handed back.
    expect(game.toAct).toBe(0)

    game = play(game, 0, { action: 'call' })
    game = play(game, 2, { action: 'check' })
    for (const street of ['flop', 'turn', 'river'] as const) {
      expect(game.phase).toBe(street)
      game = play(game, 2, { action: 'check' })
      game = play(game, 0, { action: 'check' })
    }
    expect(game.phase).toBe('showdown')
    expect(playerAt(game, 1)).toBeNull()
    // The blind the leaver had posted was won like any other chip in the pot:
    // 10 from the small blind, 20 from the big blind, 20 from the call.
    expect(game.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(50)
    // The stack they still had went with them; the 10 they had posted did not.
    expect(chipsInStacks(game)).toBe(3 * DEFAULT_STACK - (DEFAULT_STACK - 10))
  })

  it('leaves nothing for the dealer to open when a leave settles a closed street', () => {
    let game = startHand(hosted([0, 1]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    // The betting is closed and the flop is waiting for the dealer to open it.
    expect(game.awaitingReveal).toBe(true)

    // The big blind goes home before that happens, which ends the hand on the spot.
    game = leaveSeat(game, 1)
    expect(game.phase).toBe('showdown')
    expect(game.awaitingReveal).toBe(false)
    // Opened anyway, the board would deal a sixth card and the pots would be paid
    // a second time.
    expect(revealStreet(game)).toEqual({ ok: false, code: 'nothing_to_reveal' })
    expect(game.community).toEqual([])
  })

  it('moves the turn on when the player to act is the one who leaves', () => {
    // Seat 0 is to act with its small blind in front of it.
    const game = leaveSeat(startHand(table([0, 1, 2]), lowRandom), 0)
    expect(game.toAct).toBe(1)
    expect(playerAt(game, 0)).toMatchObject({ folded: true, left: true })
  })

  it('keeps the turn where it is when somebody else leaves', () => {
    let game = play(startHand(table([0, 1, 2]), lowRandom), 0, { action: 'fold' })
    expect(game.toAct).toBe(1)
    // Seat 0 is already out of the betting, so leaving cannot move it.
    game = leaveSeat(game, 0)
    expect(game.toAct).toBe(1)
    expect(playerAt(game, 0)).toMatchObject({ left: true })
  })

  it('settles the hand when the last opponent leaves it', () => {
    // Heads-up: the button posted 10, the other seat 20.
    const game = leaveSeat(startHand(table([0, 1]), lowRandom), 1)
    expect(game.phase).toBe('showdown')
    expect(playerAt(game, 1)).toBeNull()
    expect(playerAt(game, 0)!.stack).toBe(DEFAULT_STACK - 10 + 30)
    expect(canDeal(game)).toBe(false)
  })
})

describe('stepping away', () => {
  it('refuses a seat that is holding a hand', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    // Three-handed the button acts first before the flop.
    expect(game.toAct).toBe(0)
    expect(setAway(game, 0, true)).toEqual({ ok: false, code: 'in_hand' })
    // The refusal is not a fold: the hand is as it was, and the turn stays.
    expect(playerAt(game, 0)).toMatchObject({ away: false, folded: false })
    expect(game.phase).toBe('preflop')
    expect(game.toAct).toBe(0)
  })

  it('lets a seat that has folded step away, and the hand plays on', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    game = play(game, 0, { action: 'fold' })
    game = stepAway(game, 0, true)
    // Nothing of this hand was waiting for the seat: it is out of the betting
    // already, and its own fold is the one that took it out.
    expect(playerAt(game, 0)).toMatchObject({ away: true, folded: true })
    expect(game.phase).toBe('preflop')
    expect(game.toAct).toBe(1)
  })

  it('leaves an all-in seat in the pot it is already in for', () => {
    let game = play(startHand(table([0, 1, 2]), lowRandom), 0, { action: 'allin' })
    game = stepAway(game, 0, true)
    // An all-in player has no decision to make, so there is nothing to fold: the
    // chips are in the pot and the hand can still pay them.
    expect(playerAt(game, 0)).toMatchObject({ away: true, allIn: true, folded: false })
    expect(playerAt(game, 0)!.inHand).toBe(true)
  })

  it('lets a seat step away between hands', () => {
    expect(playerAt(stepAway(table([0, 1]), 0, true), 0)!.away).toBe(true)
    // The showdown is the hand that has just been paid: there is nothing left in
    // it for this seat to hold.
    const settled = play(startHand(table([0, 1]), lowRandom), 0, { action: 'fold' })
    expect(settled.phase).toBe('showdown')
    expect(playerAt(stepAway(settled, 1, true), 1)!.away).toBe(true)
  })

  it('deals the next hand around a seat that is away', () => {
    let game = stepAway(table([0, 1, 2]), 1, true)
    expect(canDeal(game)).toBe(true)

    game = startHand(game, lowRandom)
    expect(playerAt(game, 1)).toMatchObject({ inHand: false, hole: [] })
    expect(game.players.filter((player) => player.inHand).map((player) => player.seat)).toEqual([
      0, 2,
    ])
  })

  it('waits rather than dealing a hand to one seat', () => {
    // Heads-up with one seat away leaves one player at the table, which is not a
    // hand: the room waits for somebody to come back rather than dealing to them.
    expect(canDeal(stepAway(table([0, 1]), 0, true))).toBe(false)
  })

  it('refuses a seat nobody is sitting in', () => {
    expect(setAway(createGame({ roomId: 'room' }), 0, true)).toEqual({
      ok: false,
      code: 'not_seated',
    })
  })
})

describe('waiting for people', () => {
  /** Heads-up played to the river with nothing bet: the board and both hands read. */
  function readHand(): Game {
    let game = startHand(table([0, 1]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    for (let street = 0; street < 3; street += 1) {
      game = play(game, 1, { action: 'check' })
      game = play(game, 0, { action: 'check' })
    }
    expect(game.phase).toBe('showdown')
    return revealShowdown(game)
  }

  it('is the room between hands, and the seat that did not play the hand on it', () => {
    // A room with no hand on the table is the wait, whoever is sitting at it.
    expect(waitingForSeat(table([0, 1]), 0)).toBe(true)
    // A hand in progress is the seats': the wait is not where a player acts.
    const running = startHand(table([0, 1]), lowRandom)
    expect(waitingForSeat(running, 0)).toBe(false)
    // A settled hand is the seats that played it, and the wait is the seat that
    // came in after it settled (issue #260) — with nothing of the hand in it.
    const joined = joinSeat(readHand(), 2, null)
    if (!joined.ok) throw new Error(joined.code)
    expect(viewFor(joined.game, 1).phase).toBe('showdown')
    expect(viewFor(joined.game, 2)).toMatchObject({
      phase: 'waiting',
      community: [],
      pot: 0,
      handCategory: null,
      showdown: null,
      won: 0,
      delta: 0,
    })
  })

  it('keeps the result while the seat that won it is at the table', () => {
    // Down to the winner alone the result is still theirs to press on: the room
    // does not step over it to the wait and leave the press with nobody (issue
    // #291).
    const read = readHand()
    const winner = nextHandSeat(read) as number
    const alone = leaveSeat(read, winner === 0 ? 1 : 0)
    expect(canDeal(alone)).toBe(false)
    expect(waitsForPeople(alone)).toBe(false)
    expect(viewFor(alone, winner).phase).toBe('showdown')
    // The press is still offered, and it is the way back to the wait: there is no
    // hand for it to deal.
    expect(viewFor(alone, winner).dealer).toEqual({ canDeal: true })
  })

  it('gives the hand up once the seat that won it has gone', () => {
    const read = readHand()
    const winner = nextHandSeat(read) as number
    const gone = leaveSeat(read, winner)
    expect(waitsForPeople(gone)).toBe(true)

    // What the room falls back to has no board, no pot, no 役 and no chips won in
    // it: the seats that come back to the table are waiting, not reading a hand
    // they were dealt nothing of (issue #291).
    const waited = clearHand(gone)
    expect(waited.phase).toBe('waiting')
    const other = winner === 0 ? 1 : 0
    expect(viewFor(waited, other)).toMatchObject({
      phase: 'waiting',
      community: [],
      pot: 0,
      handCategory: null,
      showdown: null,
      won: 0,
      delta: 0,
    })
    // The seat keeps what the hand paid it, and the room is still not a hand.
    expect(playerAt(waited, other)?.stack).toBe(playerAt(gone, other)?.stack)
    expect(canDeal(waited)).toBe(false)
  })

  it('gives up a hand nobody won when there is no seat to deal to', () => {
    // A fold settled this one, so no seat holds the result. One player left is
    // nothing to wait on and nothing to deal to, on the board as on the phones.
    const settled = play(startHand(hosted([0, 1]), lowRandom), 0, { action: 'fold' })
    expect(settled.phase).toBe('showdown')
    expect(dealerViewFor(settled).phase).toBe('showdown')
    const left = leaveSeat(settled, 1)
    expect(waitsForPeople(left)).toBe(true)
    expect(dealerViewFor(clearHand(left)).phase).toBe('waiting')
  })

  it('never leaves a hand in progress for the wait', () => {
    // A seat folds and steps away mid-hand: the two left in it play on, and the
    // screens go on showing the hand.
    let game = startHand(table([0, 1, 2]), lowRandom)
    game = play(game, 0, { action: 'fold' })
    game = stepAway(game, 0, true)
    expect(game.phase).toBe('preflop')
    expect(waitsForPeople(game)).toBe(false)
    expect(viewFor(game, 2).phase).toBe('preflop')
  })
})

describe('coming back to the big blind', () => {
  /** The table three-handed after seat 1 sat one hand out and came back. */
  function cameBack(): Game {
    let game = startHand(stepAway(table([0, 1, 2]), 1, true), lowRandom)
    game = play(game, 0, { action: 'fold' })
    expect(game.phase).toBe('showdown')
    game = stepAway(game, 1, false)
    expect(playerAt(game, 1)).toMatchObject({ away: false, waitingForBigBlind: true })
    return game
  }

  it('deals nothing to a seat that has come back until the big blind reaches it', () => {
    const game = startHand(cameBack(), lowRandom)
    // The seat is in the ring the button walks — that is what brings the big
    // blind round to it — and it is dealt nothing before then.
    expect(playerAt(game, 1)).toMatchObject({
      inHand: false,
      hole: [],
      waitingForBigBlind: true,
    })
    expect(game.blinds?.big).not.toBe(1)
  })

  it('deals it back in on the hand it posts the big blind', () => {
    let game = startHand(cameBack(), lowRandom)
    // The hand the returning seat sits out plays on without it.
    game = play(game, 2, { action: 'fold' })
    expect(game.phase).toBe('showdown')

    game = startHand(game, lowRandom)
    expect(game.hand).toBe(3)
    expect(game.blinds).toEqual({ small: 0, big: 1 })
    expect(playerAt(game, 1)).toMatchObject({ inHand: true, waitingForBigBlind: false })
    expect(playerAt(game, 1)!.hole).toHaveLength(2)
  })

  it('deals a heads-up table instead of waiting for a button nothing moves', () => {
    // One seat away leaves nothing to deal, and the wait cannot end on its own:
    // the button only moves when a hand is dealt.
    let game = stepAway(table([0, 1]), 0, true)
    expect(canDeal(game)).toBe(false)

    game = startHand(stepAway(game, 0, false), lowRandom)
    // A hand dealt to the one seat that is not waiting is not a hand, so the wait
    // is cut short here and both seats are dealt.
    expect(game.phase).toBe('preflop')
    expect([0, 1].map((seat) => playerAt(game, seat)!.inHand)).toEqual([true, true])
    expect(playerAt(game, 0)).toMatchObject({ waitingForBigBlind: false })
    expect(playerAt(game, 0)!.hole).toHaveLength(2)
  })
})

/**
 * A seat that has been cleaned out is held for its player — the choice between
 * buying back in and giving it up is theirs — and dealt into nothing until they
 * make it. A stack of nothing inside a hand is the opposite: chips in a pot that
 * may still come back.
 */
describe('a seat that has been cleaned out', () => {
  /** Three-handed, between hands, with seat 1 left holding nothing. */
  function cleanedOut(): Game {
    return table([0, 1, 2], [DEFAULT_STACK, 0, DEFAULT_STACK])
  }

  /** Take the buy-in the game offers, and hand back the game it leaves. */
  function revive(game: Game, seat: number): Game {
    const outcome = reviveSeat(game, seat)
    if (!outcome.ok) throw new Error(`seat ${seat} revive: ${outcome.code}`)
    return outcome.game
  }

  it('is in the snapshot as waiting on its choice, and is dealt nothing', () => {
    expect(viewFor(cleanedOut(), 1).busted).toBe(true)
    // A seat with chips on it is not: there is nothing for it to answer.
    expect(viewFor(cleanedOut(), 2).busted).toBe(false)

    const game = startHand(cleanedOut(), lowRandom)
    expect(playerAt(game, 1)).toMatchObject({ inHand: false, hole: [] })
    // Out of the deal and out of the blinds, and still waiting on its choice
    // while the others play: nothing about the hand in progress is its.
    expect(game.blinds?.small).not.toBe(1)
    expect(game.blinds?.big).not.toBe(1)
    expect(viewFor(game, 1).busted).toBe(true)
  })

  it('is not a seat that is all-in for the hand on the table', () => {
    // The chips are in the pot, which may pay them back: a buy-in here would be a
    // second stack for a hand the seat is still in.
    const game = play(startHand(table([0, 1, 2]), lowRandom), 0, { action: 'allin' })
    expect(playerAt(game, 0)!.stack).toBe(0)
    expect(viewFor(game, 0).busted).toBe(false)
    expect(reviveSeat(game, 0)).toEqual({ ok: false, code: 'in_hand' })
  })

  it('takes a fresh stack and waits for the big blind', () => {
    const game = revive(cleanedOut(), 1)
    expect(playerAt(game, 1)).toMatchObject({
      stack: DEFAULT_STACK,
      stackAtStart: DEFAULT_STACK,
      waitingForBigBlind: true,
      inHand: false,
    })
    expect(viewFor(game, 1).busted).toBe(false)
  })

  it('is dealt back in by the hand the big blind reaches, and not before', () => {
    // First hand: the seat is in the ring — walking it is what brings the big
    // blind round — and posts and is dealt nothing.
    let game = startHand(revive(cleanedOut(), 1), lowRandom)
    expect(game.blinds).toEqual({ small: 1, big: 2 })
    expect(playerAt(game, 1)).toMatchObject({ inHand: false, hole: [], bet: 0 })

    // Second: still nothing, the big blind has not come round to it yet.
    game = startHand(play(game, 0, { action: 'fold' }), lowRandom)
    expect(game.blinds).toEqual({ small: 2, big: 0 })
    expect(playerAt(game, 1)!.inHand).toBe(false)

    // Third: the big blind lands on the seat, and its wait ends.
    game = startHand(play(game, 2, { action: 'fold' }), lowRandom)
    expect(game.blinds).toEqual({ small: 0, big: 1 })
    expect(playerAt(game, 1)).toMatchObject({ inHand: true, waitingForBigBlind: false })
    expect(playerAt(game, 1)!.hole).toHaveLength(2)
  })

  it('may buy back in while the others are playing that hand', () => {
    const playing = startHand(cleanedOut(), lowRandom)
    const game = revive(playing, 1)
    expect(playerAt(game, 1)).toMatchObject({ stack: DEFAULT_STACK, inHand: false })
    // Nothing about the hand in progress changes: the chips wait for the next deal.
    expect(game.phase).toBe('preflop')
    expect(game.toAct).toBe(playing.toAct)
  })

  it('refuses a seat nobody holds, and one that still has chips', () => {
    expect(reviveSeat(createGame({ roomId: 'room' }), 0)).toEqual({
      ok: false,
      code: 'not_seated',
    })
    expect(reviveSeat(cleanedOut(), 0)).toEqual({ ok: false, code: 'nothing_to_revive' })
  })
})

describe('moving seats', () => {
  it('refuses a seat that is taken, out of range, or the one the player is in', () => {
    const game = table([0, 1])
    expect(requestMove(game, 0, 1)).toEqual({ ok: false, code: 'seat_taken' })
    // The seat a player is in is theirs, so asking for it is asking for a taken one.
    expect(requestMove(game, 0, 0)).toEqual({ ok: false, code: 'seat_taken' })
    expect(requestMove(game, 0, MAX_SEATS)).toEqual({ ok: false, code: 'seat_out_of_range' })
    expect(requestMove(game, 0, -1)).toEqual({ ok: false, code: 'seat_out_of_range' })
    expect(requestMove(game, 0, 2.5)).toEqual({ ok: false, code: 'seat_out_of_range' })
    expect(requestMove(game, 5, 6)).toEqual({ ok: false, code: 'not_seated' })
  })

  it('moves a player at once between hands, with the stack they are holding', () => {
    const asked = moveTo(table([0, 1], [700, DEFAULT_STACK]), 0, 4)
    expect(asked.status).toBe('applied')
    expect(playerAt(asked.game, 0)).toBeNull()
    // The chair changes and nothing else: no stack is filled in for the seat.
    expect(playerAt(asked.game, 4)).toMatchObject({ seat: 4, stack: 700, moveTo: null })
    expect(playerAt(asked.game, 4)!.hole).toEqual([])
  })

  it('leaves the players in seat order, so a table dealt after the move starts where it says', () => {
    // The new chair is written into the seat order, not appended to the list of
    // players: the first hand of a table starts at the lowest seat, read off it.
    const game = moveTo(table([0, 1]), 0, 5).game
    expect(game.players.map((player) => player.seat)).toEqual([1, 5])
    expect(startHand(game, lowRandom).button).toBe(1)
  })

  it('moves the account and not just the seat', () => {
    const alice = joinSeat(createGame({ roomId: 'room' }), 3, 'alice')
    if (!alice.ok) throw new Error(alice.code)
    const asked = moveTo(alice.game, 3, 5)
    expect(playerAt(asked.game, 3)).toBeNull()
    expect(playerAt(asked.game, 5)!.playerId).toBe('alice')
  })

  it('waits for the next deal while a hand is running, and counts as nobody meanwhile', () => {
    const asked = moveTo(startHand(table([0, 1, 2]), lowRandom), 0, 4)
    expect(asked.status).toBe('pending')
    const game = asked.game
    // The player is in the seat they hold and asking for one nobody has: a request
    // is not a player at the seat, so the seat is still empty for anybody else.
    expect(playerAt(game, 0)).toMatchObject({ seat: 0, moveTo: 4 })
    expect(playerAt(game, 4)).toBeNull()
    expect(viewFor(game, 0).taken[4]).toBe(false)
    expect(viewFor(game, 0).moveTo).toBe(4)
    // The hand in progress is theirs to play until it is over.
    expect(game.toAct).toBe(0)
    expect(playerAt(game, 0)!.inHand).toBe(true)
    expect(playerAt(game, 0)!.hole).toHaveLength(2)
  })

  it('makes the move at the next deal, with the stack the player was holding', () => {
    let game = startHand(table([0, 1, 2], [700, DEFAULT_STACK, DEFAULT_STACK]), lowRandom)
    game = moveTo(game, 0, 4).game
    // Three-handed the button acts first, and folding round ends the hand.
    game = play(game, 0, { action: 'fold' })
    game = play(game, 1, { action: 'fold' })
    expect(game.phase).toBe('showdown')

    game = startHand(game, lowRandom)
    expect(playerAt(game, 0)).toBeNull()
    // The stack comes with the player: the new seat is neither filled in from the
    // room's starting stack nor asked to pay for the move.
    expect(playerAt(game, 4)).toMatchObject({ seat: 4, moveTo: null, stackAtStart: 700 })
    expect(game.players.map((player) => player.seat)).toEqual([1, 2, 4])
  })

  it('cancels a move when somebody takes the seat before the deal', () => {
    let game = moveTo(startHand(table([0, 1, 2]), lowRandom), 0, 4).game
    const taken = joinSeat(game, 4, 'bob')
    if (!taken.ok) throw new Error(taken.code)
    game = taken.game
    game = play(game, 0, { action: 'fold' })
    game = play(game, 1, { action: 'fold' })

    game = startHand(game, lowRandom)
    expect(playerAt(game, 0)).toMatchObject({ seat: 0, moveTo: null })
    expect(playerAt(game, 4)!.playerId).toBe('bob')
  })

  it('cancels both requests when two players asked for the same seat', () => {
    let game = moveTo(startHand(table([0, 1, 2]), lowRandom), 0, 4).game
    game = moveTo(game, 1, 4).game
    game = play(game, 0, { action: 'fold' })
    game = play(game, 1, { action: 'fold' })

    game = startHand(game, lowRandom)
    // Neither of them asked first in anything the table can read, so the seat goes
    // to nobody rather than to whoever the rules picked.
    expect(playerAt(game, 4)).toBeNull()
    expect(playerAt(game, 0)!.moveTo).toBeNull()
    expect(playerAt(game, 1)!.moveTo).toBeNull()
  })

  it('takes back a request made during a hand, and the next deal leaves the seat there', () => {
    let game = moveTo(startHand(table([0, 1, 2]), lowRandom), 0, 4).game
    game = takeBack(game, 0)

    // The request is the whole of what a cancel undoes: the seat is still the one
    // the hand is being played in, and nothing about the hand changed.
    expect(playerAt(game, 0)).toMatchObject({ seat: 0, moveTo: null, inHand: true })
    expect(viewFor(game, 0).moveTo).toBeNull()

    game = play(game, 0, { action: 'fold' })
    game = play(game, 1, { action: 'fold' })
    game = startHand(game, lowRandom)
    expect(playerAt(game, 0)).toMatchObject({ seat: 0, moveTo: null })
    expect(playerAt(game, 4)).toBeNull()
  })

  it('answers a seat with nothing waiting the same way, and refuses one nobody is in', () => {
    const game = table([0, 1])
    const nothing = takeBack(game, 0)
    // Nothing was asked for, which is what a cancel asks for: not an error, so a
    // screen that pressed twice has nothing to handle.
    expect(playerAt(nothing, 0)).toMatchObject({ seat: 0, moveTo: null })
    expect(cancelMove(game, 5)).toEqual({ ok: false, code: 'not_seated' })
  })

  it('replaces the request when a second seat is asked for', () => {
    let game = moveTo(startHand(table([0, 1, 2]), lowRandom), 0, 4).game
    game = moveTo(game, 0, 5).game
    // One request per player: the seat asked for last is the one the deal reads.
    expect(playerAt(game, 0)!.moveTo).toBe(5)
    expect(playerAt(game, 4)).toBeNull()
    expect(playerAt(game, 5)).toBeNull()
  })
})

describe('the big blind ante', () => {
  /** A three-handed table playing the design's 2/5 with a 5 ante. */
  function anteTable(ante = 5): Game {
    let game = createGame({ roomId: 'room', ante })
    for (const seat of [0, 1, 2]) {
      const joined = joinSeat(game, seat, null)
      if (!joined.ok) throw new Error(joined.code)
      game = joined.game
    }
    return game
  }

  it('comes out of the big blind before the blinds, and is pot money', () => {
    const game = startHand(anteTable(), lowRandom)
    const big = playerAt(game, game.blinds?.big as number)
    // The ante and the blind, in that order.
    expect(big?.stack).toBe(DEFAULT_STACK - 5 - 20)
    expect(big?.bet).toBe(20)
    // The ante is in the middle from the deal — chips that were paid, not bet —
    // while the blinds are still in front of their seats and counted by neither
    // screen until preflop closes (issue #290).
    expect(viewFor(game, 0).pot).toBe(5)
    expect(game.players.reduce((sum, other) => sum + other.totalBet, 0)).toBe(10 + 20)
  })

  it('is not a price anybody has to call', () => {
    const game = startHand(anteTable(), lowRandom)
    // The blind is still the bet to beat: an ante is paid, not matched.
    expect(game.currentBet).toBe(20)
    expect(game.lastRaise).toBe(20)
  })

  it('is won by whoever takes the pot, not handed back to the big blind', () => {
    // Two-handed at the design's 2/5 with a 5 ante: the big blind pays the ante
    // and then the blind, and the small blind pays neither.
    let game = createGame({ roomId: 'room', smallBlind: 2, bigBlind: 5, ante: 5 })
    for (const seat of [0, 1]) {
      const joined = joinSeat(game, seat, null)
      if (!joined.ok) throw new Error(joined.code)
      game = joined.game
    }
    game = startHand(game, lowRandom)
    const { small, big } = game.blinds as { small: number; big: number }
    game = play(game, small, { action: 'call' })
    game = play(game, big, { action: 'check' })
    // Both seats see the whole hand out, checking every street.
    while (game.phase !== 'showdown') {
      game = game.toAct === null ? reveal(game) : play(game, game.toAct, { action: 'check' })
    }

    // One pot, holding both bets and the ante: nothing is cut out by the ante.
    expect(game.pots).toHaveLength(1)
    expect(game.pots[0].amount).toBe(5 + 5 + 5)
    // So the winner is up by what the other seat put in, ante included.
    const winner = game.pots[0].winners[0]
    expect(playerAt(game, winner)!.stack).toBe(
      DEFAULT_STACK + (winner === small ? 5 + 5 : 5),
    )
  })

  it('lets a big blind all-in on the ante alone win the pot', () => {
    // Five chips at 2/5 with a 5 ante: the ante takes the whole stack before the
    // blind, so this seat holds no bet at any level and the split the pots are
    // cut by never puts it in a pot. It is still dealt in, and still can win.
    let game = createGame({
      roomId: 'room',
      smallBlind: 2,
      bigBlind: 5,
      ante: 5,
      startingStack: 5,
    })
    for (const seat of [0, 1]) {
      const joined = joinSeat(game, seat, null)
      if (!joined.ok) throw new Error(joined.code)
      game = joined.game
    }
    game = startHand(game, lowRandom)
    const { small, big } = game.blinds as { small: number; big: number }
    expect(playerAt(game, big)!.totalBet).toBe(0)
    game = play(game, small, { action: 'call' })
    while (game.phase !== 'showdown') {
      game = game.toAct === null ? reveal(game) : play(game, game.toAct, { action: 'check' })
    }

    // Both stacks went in, five each, and the ante is the whole of the big
    // blind's: one pot of ten, both of them in it.
    expect(game.pots).toHaveLength(1)
    expect(game.pots[0].amount).toBe(10)
    expect(game.pots[0].seats).toContain(big)
    const handOf = (seat: number) =>
      evaluate([...playerAt(game, seat)!.hole, ...game.community])
    const better = compare(handOf(big), handOf(small))
    expect(better).not.toBe(0)
    const winner = better > 0 ? big : small
    expect(game.pots[0].winners).toEqual([winner])
    expect(playerAt(game, winner)!.stack).toBe(10)
    expect(playerAt(game, better > 0 ? small : big)!.stack).toBe(0)
  })

  it('is nothing at all unless the room asks for it', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    expect(game.ante).toBe(0)
    expect(game.players.reduce((sum, other) => sum + other.totalBet, 0)).toBe(30)
  })
})

describe('the next hand the table waits on', () => {
  /** Three seats, every street checked out: the hands are compared. */
  function showdown(): Game {
    let game = startHand(table([0, 1, 2]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'call' })
    game = play(game, 2, { action: 'check' })
    for (const phase of ['flop', 'turn', 'river'] as const) {
      expect(game.phase).toBe(phase)
      for (const seat of [1, 2, 0]) game = play(game, seat, { action: 'check' })
    }
    return game
  }

  it('is the seat that won the hand', () => {
    const game = showdown()
    const winners = game.pots[0].winners
    expect(winners.length).toBeGreaterThan(0)
    expect(winners).toContain(nextHandSeat(game))
    expect(game.pots[0].amount).toBeGreaterThan(0)
  })

  it('is the best position among the seats that split the pot', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    // A royal flush on the board: no hole card improves it, so every seat still
    // in plays it and the pot is split. Popped from the end: Ts Js Qs, Ks, As.
    game.deck = parseCards('As Ks Qs Js Ts')
    playerAt(game, 0)!.hole = parseCards('2c 3d')
    playerAt(game, 1)!.hole = parseCards('2d 3c')
    playerAt(game, 2)!.hole = parseCards('2h 3s')
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'call' })
    game = play(game, 2, { action: 'check' })
    for (const phase of ['flop', 'turn', 'river'] as const) {
      expect(game.phase).toBe(phase)
      for (const seat of [1, 2, 0]) game = play(game, seat, { action: 'check' })
    }

    expect(game.pots[0].winners.slice().sort()).toEqual([0, 1, 2])
    // The button is the position that acts last, so it is the one the split is
    // left to: going back from it, no other seat comes first.
    expect(nextHandSeat(game)).toBe(game.button)
    // One seat of the split giving the table up does not hand the room the deal:
    // the winners are read as a whole, and the rest of them hold it still.
    const read = revealShowdown(game)
    expect(dealsItself(leaveSeat(read, nextHandSeat(game) as number))).toBe(false)
  })

  it('is the room’s to deal when a fold settled the hand', () => {
    const folded = play(startHand(table([0, 1]), lowRandom), 0, { action: 'fold' })
    expect(folded.wentToShowdown).toBe(false)
    expect(nextHandSeat(folded)).toBeNull()
    expect(dealsItself(folded)).toBe(true)
  })

  it('falls to the rest of the table when every winner has left', () => {
    // A settled hand is on the felt with nobody to clear it, which is a table
    // that can never deal again: the right is a seat's, so it passes on.
    const game = showdown()
    const winner = nextHandSeat(game) as number
    const after = leaveSeat(game, winner)
    const next = nextHandSeat(after)
    expect(next).not.toBe(winner)
    expect(after.players.map((player) => player.seat)).toContain(next)
  })

  it('is the room’s to deal once it has read a hand whose winners have gone', () => {
    // The result screen is the winning seat's to press on, so it is nobody's once
    // every winner has gone: a room waiting on that press would hold a result no
    // seat at the table was dealt, and the one that comes back to it reads the
    // old hand again (issue #291).
    const game = showdown()
    const winner = nextHandSeat(game) as number
    const read = revealShowdown(game)
    // While the winner is at the table the deal is theirs, even with somebody
    // else gone: that is the press the result screen is left standing for.
    const other = [0, 1, 2].find((seat) => seat !== winner) as number
    expect(dealsItself(read)).toBe(false)
    expect(dealsItself(leaveSeat(read, other))).toBe(false)
    expect(dealsItself(leaveSeat(read, winner))).toBe(true)
  })

  it('is the room’s to deal when a newcomer takes the winner’s seat', () => {
    // What is left of a winner who has gone is the seat number, and that seat is
    // the next player's: they were not dealt the hand, so the deal is nobody's and
    // the room takes it rather than waiting on a press the seat no longer holds
    // (issue #291).
    const read = revealShowdown(showdown())
    const winner = nextHandSeat(read) as number
    const gone = leaveSeat(read, winner)
    const taken = joinSeat(gone, winner, 'newcomer')
    if (!taken.ok) throw new Error(taken.code)
    expect(playerAt(taken.game, winner)?.inHand).toBe(false)
    expect(dealsItself(taken.game)).toBe(true)
  })

  it('waits for the table to read the hand before it deals over it', () => {
    // Every winner gone is the room's deal, but not over cards nobody has turned
    // up: the sequence is the table's until it is read, as it is for a seat's
    // press (`held`).
    const game = showdown()
    const gone = leaveSeat(game, nextHandSeat(game) as number)
    expect(gone.showdown?.revealed).toBe(false)
    expect(dealsItself(gone)).toBe(false)
    expect(dealsItself(revealShowdown(gone))).toBe(true)
  })

  it('stays with the hand while it is being played', () => {
    expect(nextHandSeat(startHand(table([0, 1]), lowRandom))).toBeNull()
    expect(dealsItself(startHand(table([0, 1]), lowRandom))).toBe(false)
  })
})

/**
 * Who deals the first hand (issue #252): never the room. A room is made for people
 * to gather at, and the hand that opens its play waits for a person — the board in
 * a room with a dealer, a seat in a room with none.
 */
describe('the first hand of a room', () => {
  it('waits for a person in a room with a dealer', () => {
    const game = hosted([0, 1])
    expect(game.hand).toBe(0)
    expect(game.dealer).not.toBeNull()
    expect(dealsItself(game)).toBe(false)
  })

  it('waits for a seat when nobody deals it', () => {
    const game = table([0, 1])
    expect(game.hand).toBe(0)
    expect(game.dealer).toBeNull()
    expect(dealsItself(game)).toBe(false)
    expect(startsFirstHand(game, playerAt(game, 0))).toBe(true)
    expect(startsFirstHand(game, playerAt(game, 1))).toBe(true)
  })

  it('is the room’s to deal only once the play has begun', () => {
    // A hand a fold settled has no result screen to press on: the room's own
    // timer deals the next one.
    const settled = play(startHand(table([0, 1]), lowRandom), 0, { action: 'fold' })
    expect(dealsItself(settled)).toBe(true)
    // And not while only one player is at the table: `canDeal` holds it.
    expect(dealsItself(leaveSeat(settled, 0))).toBe(false)
  })
})
