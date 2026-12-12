import { describe, expect, it } from 'vitest'
import {
  act,
  canDeal,
  createGame,
  DEFAULT_BIG_BLIND,
  DEFAULT_SMALL_BLIND,
  DEFAULT_STACK,
  joinSeat,
  leaveSeat,
  MAX_SEATS,
  playerAt,
  revealStreet,
  setAway,
  startHand,
  viewFor,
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
  function stepAway(game: Game, seat: number, away: boolean): Game {
    const outcome = setAway(game, seat, away)
    if (!outcome.ok) throw new Error(`seat ${seat} away: ${outcome.code}`)
    return outcome.game
  }

  it('folds the seat out of the hand in progress and moves the turn on', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    // Three-handed the button acts first before the flop.
    expect(game.toAct).toBe(0)

    game = stepAway(game, 0, true)
    expect(playerAt(game, 0)).toMatchObject({ away: true, folded: true })
    // The chips the seat already put in stay in the pot, and the table is not
    // waiting for a player who is not there.
    expect(game.phase).toBe('preflop')
    expect(game.toAct).toBe(1)
    expect(reject(game, 0, { action: 'check' })).toBe('not_your_turn')
  })

  it('ends the hand when the seat that steps away was the last one still in it', () => {
    let game = startHand(table([0, 1]), lowRandom)
    // Not this player's turn: going away still takes them out of the hand, and
    // the hand is over because nobody else is in it.
    game = stepAway(game, 1, true)
    expect(game.phase).toBe('showdown')
    expect(game.wentToShowdown).toBe(false)
    expect(chipsInStacks(game)).toBe(2 * DEFAULT_STACK)
  })

  it('leaves an all-in seat in the pot it is already in for', () => {
    let game = play(startHand(table([0, 1, 2]), lowRandom), 0, { action: 'allin' })
    game = stepAway(game, 0, true)
    // An all-in player has no decision to make, so there is nothing to fold: the
    // chips are in the pot and the hand can still pay them.
    expect(playerAt(game, 0)).toMatchObject({ away: true, allIn: true, folded: false })
    expect(playerAt(game, 0)!.inHand).toBe(true)
  })

  it('deals the next hand around a seat that is away, and deals it back in', () => {
    let game = stepAway(table([0, 1, 2]), 1, true)
    expect(canDeal(game)).toBe(true)

    game = startHand(game, lowRandom)
    expect(playerAt(game, 1)).toMatchObject({ inHand: false, hole: [] })
    expect(game.players.filter((player) => player.inHand).map((player) => player.seat)).toEqual([
      0, 2,
    ])

    // Coming back is the flag and nothing else: the hand they missed stays
    // missed, and the next deal is theirs again.
    game = play(game, 0, { action: 'fold' })
    expect(game.phase).toBe('showdown')
    game = stepAway(game, 1, false)
    game = startHand(game, lowRandom)
    expect(playerAt(game, 1)).toMatchObject({ inHand: true })
    expect(playerAt(game, 1)!.hole).toHaveLength(2)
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

  it('does not move the turn when a seat that is not to act steps away', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    expect(game.toAct).toBe(0)
    // Seat 1 sits behind the player to act. Its fold leaves the turn on seat 0
    // rather than handing seat 2 the move out of order.
    const after = stepAway(game, 1, true)
    expect(playerAt(after, 1)!.folded).toBe(true)
    expect(after.toAct).toBe(0)
  })

  it('folds a seat that steps away while a street waits to be opened', () => {
    // A room with a dealer stops at every close, so seat 1 steps away with the
    // flop still in the deck and no turn held by anyone.
    let game = startHand(hosted([0, 1, 2]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'call' })
    game = play(game, 2, { action: 'check' })
    expect(game.awaitingReveal).toBe(true)

    game = stepAway(game, 1, true)
    expect(playerAt(game, 1)).toMatchObject({ away: true, folded: true })
    expect(game.toAct).toBeNull()

    // Opening the street is what moves the hand on, and the turn it lands on is a
    // seat that is at the table: the away seat is never asked to act.
    game = reveal(game)
    expect(game.phase).toBe('flop')
    expect(game.toAct).toBe(2)
  })

  it('ends the hand when the fold under a waiting street leaves one seat in it', () => {
    // The same state with the fold taking the last other player out: the hand is
    // over even though the street was never opened, and nothing is left waiting
    // for the room to open it.
    let game = startHand(hosted([0, 1]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    expect(game.awaitingReveal).toBe(true)

    game = stepAway(game, 1, true)
    expect(game.phase).toBe('showdown')
    expect(game.wentToShowdown).toBe(false)
    expect(game.awaitingReveal).toBe(false)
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
    // The ante is in the middle with the blinds: chips that were paid, not bet.
    expect(viewFor(game, 0).pot).toBe(5 + 10 + 20)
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
