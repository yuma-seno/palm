import { describe, expect, it } from 'vitest'
import {
  act,
  canDeal,
  clearHand,
  createGame,
  dealerViewFor,
  joinSeat,
  leaveSeat,
  playerAt,
  autoOpenAllIn,
  muckHand,
  openHand,
  requestMove,
  revealShowdown,
  showdownComplete,
  revealStreet,
  setAway,
  startHand,
  viewFor,
  waitsForPeople,
  DEFAULT_STACK,
  type Game,
} from './engine'
import { FLUSH, PAIR } from './hand'
import { cardSignatures, lowRandom, parseCards } from './testing'

function table(seats: number[]): Game {
  let game = createGame({ roomId: 'room' })
  for (const seat of seats) {
    const joined = joinSeat(game, seat, null)
    if (!joined.ok) throw new Error(`seat ${seat}: ${joined.code}`)
    game = joined.game
  }
  return game
}

/** The same table, with the room's owner running it from outside the seats. */
function hosted(seats: number[]): Game {
  let game = createGame({ roomId: 'room', dealer: 'host' })
  for (const seat of seats) {
    const joined = joinSeat(game, seat, `player-${seat}`)
    if (!joined.ok) throw new Error(`seat ${seat}: ${joined.code}`)
    game = joined.game
  }
  return game
}

/** A room with a dealer, playing in its own seat: the phone and the board are one account. */
function dealerSeated(): Game {
  const game = createGame({ roomId: 'room', dealer: 'host' })
  const host = joinSeat(game, 0, 'host')
  if (!host.ok) throw new Error(host.code)
  const player = joinSeat(host.game, 1, 'player-1')
  if (!player.ok) throw new Error(player.code)
  return player.game
}

function play(
  game: Game,
  seat: number,
  action: { action: 'check' | 'call' | 'fold' | 'bet' | 'allin'; amount?: number },
): Game {
  const outcome = act(game, seat, action)
  if (!outcome.ok) throw new Error(`seat ${seat} ${action.action}: ${outcome.code}`)
  return outcome.game
}

function reveal(game: Game): Game {
  const outcome = revealStreet(game)
  if (!outcome.ok) throw new Error(`reveal: ${outcome.code}`)
  return outcome.game
}

describe('the state a client is sent', () => {
  it('holds the player’s own cards and nobody else’s', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    for (const seat of [0, 1, 2]) {
      const view = viewFor(game, seat)
      expect(view.holeCards).toEqual(playerAt(game, seat)!.hole)
      const body = JSON.stringify(view)
      const otherHoleCards = game.players
        .filter((player) => player.seat !== seat)
        .flatMap((player) => player.hole)
      for (const signature of cardSignatures(otherHoleCards)) {
        expect(body).not.toContain(signature)
      }
    }
  })

  it('carries the board the way the table shows it, and no other player’s chips', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'call' })
    game = play(game, 2, { action: 'check' })
    expect(game.community).toHaveLength(3)

    // The board is public — every seat reads the same cards off the table.
    const [first, second, third] = [0, 1, 2].map((seat) => viewFor(game, seat))
    expect(first.community).toEqual(game.community)
    expect(second.community).toEqual(first.community)
    expect(third.community).toEqual(first.community)

    // Hole cards stay the opposite: only the player's own.
    const body = JSON.stringify(first)
    const otherHoleCards = game.players
      .filter((player) => player.seat !== 0)
      .flatMap((player) => player.hole)
    for (const signature of cardSignatures(otherHoleCards)) {
      expect(body).not.toContain(signature)
    }

    // Preflop the board is empty, as it is on the table.
    expect(viewFor(startHand(table([0, 1]), lowRandom), 0).community).toEqual([])

    expect(Object.keys(first).sort()).toEqual([
      'actionResult',
      'ante',
      'away',
      'bet',
      'bigBlind',
      'busted',
      'callAmount',
      'canAway',
      'community',
      'currentBet',
      'dealer',
      'delta',
      'hand',
      'handCategory',
      'hasDealer',
      'holeCards',
      'isTurn',
      'minBet',
      'moveTo',
      'nextDeal',
      'phase',
      'post',
      'pot',
      'roomId',
      'seat',
      'seats',
      'showdown',
      'smallBlind',
      'stack',
      'taken',
      'toAct',
      'waitingForBigBlind',
      'wentToShowdown',
      'won',
    ])
  })

  it('tells each player whether it is their turn and what a call costs', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    expect(viewFor(game, 0)).toMatchObject({ seat: 0, isTurn: true, callAmount: 20, bet: 0 })
    expect(viewFor(game, 1)).toMatchObject({ seat: 1, isTurn: false, callAmount: 10, bet: 10 })
    expect(viewFor(game, 2)).toMatchObject({ seat: 2, isTurn: false, callAmount: 0, bet: 20 })
  })

  it('reads one pot on both screens, and takes a street’s chips when it closes', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    // A blind is chips in front of a seat, not chips settled in the middle: the
    // phones wait for the street to close, exactly as the board does (issue #290).
    expect(viewFor(game, 0)).toMatchObject({ pot: 0, currentBet: 20 })
    game = play(game, 0, { action: 'call' })
    // A call adds the caller's chips to the pot and leaves the price where it is.
    expect(viewFor(game, 1)).toMatchObject({ pot: 0, currentBet: 20, callAmount: 10 })
    // The same pot and price from every seat: both are on the table, and the
    // screen sizes a carried bet against them.
    expect([0, 1, 2].map((seat) => viewFor(game, seat).pot)).toEqual([0, 0, 0])
    expect([0, 1, 2].map((seat) => viewFor(game, seat).currentBet)).toEqual([20, 20, 20])

    // Preflop closes on the big blind's check, and a dealerless room opens the
    // flop in the same call: the street's chips are the middle now.
    game = play(game, 1, { action: 'call' })
    game = play(game, 2, { action: 'check' })
    expect(game.community).toHaveLength(3)
    expect(viewFor(game, 0).pot).toBe(60)
    // One figure: what the board reads is what the phones were sent.
    expect(dealerViewFor(game).settledPot).toBe(60)
  })

  it('reports the player’s own last action', () => {
    const game = play(startHand(table([0, 1, 2]), lowRandom), 0, { action: 'call' })
    expect(viewFor(game, 0).actionResult).toEqual({ action: 'call', amount: 20 })
    expect(viewFor(game, 1).actionResult).toBeNull()
  })

  it('is empty for a spectator, and for a player who is not in the hand', () => {
    let game = startHand(table([0, 1]), lowRandom)
    expect(viewFor(game, null)).toEqual({
      roomId: 'room',
      phase: 'preflop',
      seat: null,
      hand: 1,
      seats: 10,
      taken: [true, true, false, false, false, false, false, false, false, false],
      hasDealer: false,
      dealer: null,
      holeCards: [],
      community: [],
      stack: 0,
      bet: 0,
      // The blinds are still in front of their seats, so the middle is empty.
      pot: 0,
      currentBet: 20,
      isTurn: false,
      toAct: 0,
      callAmount: 0,
      minBet: 0,
      smallBlind: 10,
      bigBlind: 20,
      ante: 0,
      post: null,
      actionResult: null,
      handCategory: null,
      wentToShowdown: false,
      delta: 0,
      won: 0,
      away: false,
      waitingForBigBlind: false,
      canAway: false,
      busted: false,
      moveTo: null,
      nextDeal: null,
      showdown: null,
    })

    const joined = joinSeat(game, 2, null)
    if (!joined.ok) throw new Error(joined.code)
    game = joined.game
    expect(viewFor(game, 2)).toMatchObject({ seat: 2, holeCards: [], isTurn: false })
  })

  it('says whether the player may step away, and where a move they asked for is going', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    // A seat holding a hand is not one to step away from.
    expect(viewFor(game, 0)).toMatchObject({ canAway: false, moveTo: null })
    // A folded seat has nothing left in the hand to wait for.
    expect(viewFor(play(game, 0, { action: 'fold' }), 0)).toMatchObject({ canAway: true })
    // And between hands there is no hand to hold anybody in their seat.
    const settled = play(startHand(table([0, 1]), lowRandom), 0, { action: 'fold' })
    expect(viewFor(settled, 1).canAway).toBe(true)

    const asked = requestMove(game, 0, 4)
    if (!asked.ok) throw new Error(asked.code)
    // The seat asked for is nobody's until the deal makes it theirs: the snapshot
    // still holds the seat they are in, and the ring still draws 4 as empty.
    expect(viewFor(asked.game, 0)).toMatchObject({ seat: 0, moveTo: 4 })
    expect(viewFor(asked.game, 0).taken[4]).toBe(false)
    expect(viewFor(asked.game, 2).moveTo).toBeNull()
  })

  it('says when a seat has come back and is waiting for the big blind', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    game = play(game, 0, { action: 'fold' })
    game = play(game, 1, { action: 'fold' })
    expect(game.phase).toBe('showdown')
    const away = setAway(game, 1, true)
    if (!away.ok) throw new Error(away.code)
    const back = setAway(away.game, 1, false)
    if (!back.ok) throw new Error(back.code)

    // Away is over and the seat is held, but nothing is dealt to it until the big
    // blind arrives: the screen is told which of the two it is.
    expect(viewFor(back.game, 1)).toMatchObject({
      away: false,
      waitingForBigBlind: true,
      canAway: true,
    })
  })

  it('says how big the table is, so a player knows when it is full', () => {
    const game = createGame({ roomId: 'room', seats: 4 })
    expect(viewFor(game, null).seats).toBe(4)
  })

  it('says whether the room has a dealer, and never who it is', () => {
    // The showdown counts down to a next hand the room deals itself; a room with
    // a dealer has none of that coming, so the player is told which room it is in.
    expect(viewFor(startHand(hosted([0, 1]), lowRandom), 0).hasDealer).toBe(true)
    expect(viewFor(startHand(table([0, 1]), lowRandom), 0).hasDealer).toBe(false)

    // The identity behind the dealer is the room's own business: a seat knows
    // whether this room deals by hand, not which account does it.
    const body = JSON.stringify(viewFor(startHand(hosted([0, 1]), lowRandom), 0))
    expect(body).not.toContain('host')
  })

  it('offers the first deal at a dealerless table, and no deal after it', () => {
    // A dealerless room has no dealer to be, so the room's first hand — the one
    // it does not deal itself — is offered to the seats in it, whoever made the
    // room. No hand after that one is, and no street is on any seat.
    const game = createGame({ roomId: 'room', mode: 'dealerless', dealer: 'host' })
    const host = joinSeat(game, 0, 'host')
    if (!host.ok) throw new Error(host.code)
    const player = joinSeat(host.game, 1, 'player-1')
    if (!player.ok) throw new Error(player.code)

    expect(viewFor(player.game, 0)).toMatchObject({
      hasDealer: false,
      dealer: { canDeal: true },
    })
    expect(viewFor(player.game, 1).dealer).toEqual({ canDeal: true })

    const dealt = startHand(player.game, lowRandom)
    expect(viewFor(dealt, 0).dealer).toBeNull()
    expect(viewFor(dealt, 1).dealer).toBeNull()
  })

  it('offers no seat of a room with a dealer anything to press', () => {
    // Issue #252: the board deals the first hand of a room with a dealer, and the
    // room opens every street itself, so a seat of that room — the dealer's own
    // account included — is offered neither.
    const seated = dealerSeated()
    expect(viewFor(seated, 0).dealer).toBeNull()
    expect(viewFor(seated, 1).dealer).toBeNull()
    expect(viewFor(seated, null).dealer).toBeNull()

    // The betting closes on the players' own actions and the street waits, but
    // it waits for the room's own timer rather than for a person.
    const closed = play(play(startHand(seated, lowRandom), 0, { action: 'call' }), 1, {
      action: 'check',
    })
    expect(closed.awaitingReveal).toBe(true)
    expect(viewFor(closed, 0).dealer).toBeNull()
    expect(viewFor(closed, 1).dealer).toBeNull()

    // A room nobody owns has no dealer anywhere, and neither does a room whose
    // dealer is not sitting in it.
    expect(viewFor(startHand(table([0, 1]), lowRandom), 0).dealer).toBeNull()
    expect(viewFor(startHand(hosted([0, 1]), lowRandom), 0).dealer).toBeNull()
  })
})

describe('the showdown a client is sent', () => {
  /**
   * Two players with the cards forced: one seat flushes the board, the other
   * holds a pair. A room with a dealer leaves each street waiting to be opened, so
   * `byHand` makes that move between the streets a dealerless room opens itself.
   */
  function toShowdown(base: Game = table([0, 1]), winner = 0, byHand = false): Game {
    let game = startHand(base, lowRandom)
    // Popped from the end: 2h 9h Qh, then 3c, then 4d.
    game.deck = parseCards('4d 3c Qh 9h 2h')
    playerAt(game, winner)!.hole = parseCards('Ah Kh')
    playerAt(game, 1 - winner)!.hole = parseCards('As Ad')
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    for (let street = 0; street < 3; street += 1) {
      if (byHand) game = reveal(game)
      game = play(game, 1, { action: 'check' })
      game = play(game, 0, { action: 'check' })
    }
    return game
  }

  /** The same hand, read: the sequence the room runs is over, and the result is the table's. */
  function shown(base: Game = table([0, 1]), winner = 0, byHand = false): Game {
    return revealShowdown(toShowdown(base, winner, byHand))
  }

  it('names your own hand, and nobody else’s', () => {
    const game = shown()
    expect(game.phase).toBe('showdown')
    expect(viewFor(game, 0).handCategory).toBe(FLUSH)
    expect(viewFor(game, 1).handCategory).toBe(PAIR)
    expect(viewFor(game, null).handCategory).toBeNull()
  })

  /** The room's clock for the sequence the hand is running: 1s to the button. */
  const clock = { since: 5_000, openAt: 6_000, resultSince: null, resultAt: null }

  it('starts an open sequence at the settle, and keeps the result off the wire', () => {
    const game = toShowdown()
    const view = viewFor(game, 0, null, clock)
    expect(view.showdown).toMatchObject({
      since: 5_000,
      openAt: 6_000,
      resultAt: null,
      revealed: false,
      canOpen: true,
      canMuck: false,
    })
    // Nothing of the result is in it: the hand is the seat's own, and it has not
    // been turned up yet. The stack is the one the hand was dealt with, too.
    expect(view.handCategory).toBeNull()
    expect(view.won).toBe(0)
    expect(view.delta).toBe(0)
    expect(view.stack).toBe(DEFAULT_STACK)
    expect(view.dealer).toBeNull()
  })

  it('tells every seat who opened, and offers マック only to a hand losing to one', () => {
    const game = toShowdown()
    // The flush is seat 0's and the pair is seat 1's: the pair may be given up
    // once the flush is shown, and the flush never may.
    const opened = openHand(game, 0)
    if (!opened.ok) throw new Error(opened.code)
    const seen = viewFor(opened.game, 1, null, clock)
    expect(seen.showdown?.opened.slice(0, 2)).toEqual([true, false])
    expect(seen.showdown?.canOpen).toBe(true)
    expect(seen.showdown?.canMuck).toBe(true)
    expect(viewFor(opened.game, 0, null, clock).showdown?.canOpen).toBe(false)
    expect(muckHand(opened.game, 0)).toEqual({ ok: false, code: 'cannot_muck' })

    const mucked = muckHand(opened.game, 1)
    if (!mucked.ok) throw new Error(mucked.code)
    expect(viewFor(mucked.game, 1, null, clock).showdown?.mucked.slice(0, 2)).toEqual([false, true])
    expect(showdownComplete(mucked.game)).toBe(true)
  })

  it('keeps the board quiet until the hand on the table is read', () => {
    const game = toShowdown()
    const held = dealerViewFor(game, clock)
    // No hand, no winner, and no press: the board reads the result off the same
    // cards the phones would.
    expect(held.canDeal).toBe(false)
    expect(held.players.every((player) => player.handCategory === null)).toBe(true)
    expect(held.pots.every((pot) => pot.winners.length === 0)).toBe(true)
    // A sequence with no clock cannot run, so the board reads the result at once.
    expect(dealerViewFor(game).players.some((player) => player.handCategory !== null)).toBe(true)
  })

  it('does not name a hand the table never saw, on the board either', () => {
    const opened = openHand(toShowdown(), 0)
    if (!opened.ok) throw new Error(opened.code)
    const mucked = muckHand(opened.game, 1)
    if (!mucked.ok) throw new Error(mucked.code)
    const read = revealShowdown(mucked.game)
    // The flush was shown and is named; the pair was given up and is not.
    expect(viewFor(read, 0, null, clock).handCategory).toBe(FLUSH)
    expect(viewFor(read, 1, null, clock).handCategory).toBeNull()
    const board = dealerViewFor(read, clock)
    expect(board.players[0].handCategory).toBe(FLUSH)
    expect(board.players[1].handCategory).toBeNull()
  })

  it('reads the result only once the room reveals it', () => {
    const opened = openHand(toShowdown(), 0)
    if (!opened.ok) throw new Error(opened.code)
    const read = revealShowdown(opened.game)
    expect(viewFor(read, 0, null, clock)).toMatchObject({
      handCategory: FLUSH,
      won: 40,
      delta: 20,
      stack: DEFAULT_STACK + 20,
      showdown: { revealed: true },
    })
    expect(viewFor(read, 0, null, clock).dealer).toEqual({ canDeal: true })
  })

  it('turns up every all-in seat on the room’s beat, and nobody else', () => {
    let game = startHand(table([0, 1]), lowRandom)
    // Popped from the end: 2c, then 7d 9s 3h, then 4c.
    game.deck = parseCards('4c 3h 9s 7d 2c')
    playerAt(game, 0)!.hole = parseCards('Qh Qd')
    playerAt(game, 1)!.hole = parseCards('Kh Kd')
    game = play(play(game, 0, { action: 'allin' }), 1, { action: 'allin' })
    expect(game.showdown?.opened).toEqual([])

    const opened = autoOpenAllIn(game)
    expect(opened.showdown?.opened).toEqual([0, 1])
    expect(showdownComplete(opened)).toBe(true)
    // Nothing left to open: the room's own beat changes nothing.
    expect(autoOpenAllIn(opened)).toBe(opened)
  })

  it('offers the first look to the river’s aggressor, or to the best position', () => {
    // The river was checked around, so the best position — the button — is owed
    // the first look.
    const checked = toShowdown()
    expect(checked.showdown?.first).toBe(checked.button)

    // A river bet and a call: the bettor moved the price last and is owed it.
    let bet = startHand(table([0, 1]), lowRandom)
    bet = play(bet, 0, { action: 'call' })
    bet = play(bet, 1, { action: 'check' })
    for (let street = 0; street < 2; street += 1) {
      bet = play(bet, 1, { action: 'check' })
      bet = play(bet, 0, { action: 'check' })
    }
    bet = play(bet, 1, { action: 'bet', amount: 20 })
    bet = play(bet, 0, { action: 'call' })
    expect(bet.phase).toBe('showdown')
    expect(bet.showdown?.first).toBe(1)
  })

  it('holds the seats still until the hand is read', () => {
    const game = toShowdown()
    // Who opened and who is owed the first look are recorded by seat, so a chair
    // that changed underneath the sequence would hand one seat's hand to another.
    expect(requestMove(game, 0, 2)).toEqual({ ok: false, code: 'wrong_phase' })
    expect(requestMove(revealShowdown(game), 0, 2)).toMatchObject({
      ok: true,
      status: 'applied',
    })
  })

  it('measures what the hand did to your stack, and only yours', () => {
    const game = shown()
    expect(viewFor(game, 0).delta).toBe(20)
    expect(viewFor(game, 1).delta).toBe(-20)
    expect(viewFor(game, 0).stack).toBe(DEFAULT_STACK + 20)
  })

  it('says what the pots paid each seat, which is not the same figure as the stack', () => {
    // The seat flushes the board out of a 40 pot, 20 of it its own: it is told it
    // took 40 out of the middle and is 20 of stack up on the hand (issue #252).
    const game = shown()
    expect(viewFor(game, 0).won).toBe(40)
    expect(viewFor(game, 1).won).toBe(0)
    expect(viewFor(game, null).won).toBe(0)
  })

  it('leaves out the chips the hand ended with still in front of the seat', () => {
    // Heads-up the small blind folds its 10 and the big blind takes 30: its own 20
    // was never called, so it reads as a bet coming back rather than as a win, and
    // the two figures agree (issue #252, the second round).
    const folded = play(startHand(table([0, 1]), lowRandom), 0, { action: 'fold' })
    expect(folded.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(30)
    expect(playerAt(folded, 1)?.bet).toBe(20)
    expect(viewFor(folded, 1).won).toBe(10)
    expect(viewFor(folded, 1).delta).toBe(10)
    expect(viewFor(folded, 0).won).toBe(0)
  })

  it('keeps the chips a street that closed put in, and drops only the live bet', () => {
    // A flop bet called by both is settled into the pot when the street closes; the
    // turn's own bet is still in front of the seat that made it when the hand ends.
    let game = startHand(table([0, 1]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    // Heads-up the big blind acts first on every street after the flop.
    game = play(game, 1, { action: 'bet', amount: 40 })
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'bet', amount: 80 })
    game = play(game, 0, { action: 'fold' })

    // 20 + 20 before the flop, 40 + 40 on it: the 120 the board read out is what
    // the seat is told it won, and the 80 still in front of it on the turn is not.
    expect(game.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(200)
    expect(playerAt(game, 1)?.bet).toBe(80)
    expect(viewFor(game, 1).won).toBe(120)
    expect(viewFor(game, 1).delta).toBe(60)
  })

  it('hands the next hand to the seat that won it, and to nobody else', () => {
    const game = shown()
    // A seat flushes the board and the other holds a pair: one winner, and the
    // next hand waits on that seat's press, in a room with a dealer and in one
    // without alike. No other seat is told about one.
    expect(viewFor(game, 0).dealer).toEqual({ canDeal: true })
    expect(viewFor(game, 1).dealer).toBeNull()
    // A spectator holds no seat, so it is offered nothing to press.
    expect(viewFor(game, null).dealer).toBeNull()
  })

  it('keeps the deal off the seat holding the room’s dealer', () => {
    // The dealer's account is seated, and the other seat flushes it. The hand is
    // the winning seat's to deal, so the account's own phone is offered nothing:
    // the result screen carries one deal button, and it is on the winner's.
    const game = shown(dealerSeated(), 1, true)
    expect(game.phase).toBe('showdown')
    expect(viewFor(game, 0).dealer).toBeNull()
    expect(viewFor(game, 1).dealer).toEqual({ canDeal: true })
  })

  it('offers nothing to deal on a hand a fold settled', () => {
    // A fold settles the hand into the room's own wait: it deals the next one in
    // five seconds, so no seat is offered the press the room is already making.
    const folded = play(startHand(dealerSeated(), lowRandom), 0, { action: 'fold' })
    expect(folded.wentToShowdown).toBe(false)
    expect(viewFor(folded, 0).dealer).toBeNull()
    expect(viewFor(folded, 1).dealer).toBeNull()
  })

  it('has no hand to name when everyone else folded', () => {
    let game = startHand(table([0, 1]), lowRandom)
    game = play(game, 0, { action: 'fold' })
    expect(game.phase).toBe('showdown')
    expect(viewFor(game, 0).handCategory).toBeNull()
    expect(viewFor(game, 1).handCategory).toBeNull()
    expect(viewFor(game, 0).delta).toBe(-10)
    expect(viewFor(game, 1).delta).toBe(10)
  })

  it('says whether the hand reached the showdown, so the result knows whether to turn it up', () => {
    // The hands were compared: the cards were shown at the table, and the result
    // repeats them.
    expect(viewFor(toShowdown(), 0).wentToShowdown).toBe(true)

    // A pot won by folds was settled with nothing turned up, and every seat is
    // told so.
    const folded = play(startHand(table([0, 1]), lowRandom), 0, { action: 'fold' })
    expect(folded.phase).toBe('showdown')
    expect(viewFor(folded, 1).wentToShowdown).toBe(false)
    expect(viewFor(folded, 0).wentToShowdown).toBe(false)
  })

  it('carries the room’s own wait, and none when the next hand is a person’s', () => {
    // The room decides when it deals; the client is handed the two ends of that
    // wait rather than a length of its own, and they are the clock the room's own
    // alarm deals on.
    const folded = play(startHand(table([0, 1]), lowRandom), 0, { action: 'fold' })
    const wait = { since: 1_000, at: 6_000 }
    expect(viewFor(folded, 0, wait).nextDeal).toEqual(wait)

    // A hand the showdown decided waits on a seat, not a timer, so there is no
    // alarm to count down to.
    expect(viewFor(toShowdown(), 0, null).nextDeal).toBeNull()
  })

  it('sends a seat filled after the hand settled the wait, and no win that is not its own', () => {
    // Heads-up the button folds its small blind and the big blind takes the pot.
    const folded = play(startHand(table([0, 1]), lowRandom), 0, { action: 'fold' })
    expect(viewFor(folded, 1).won).toBe(10)

    // The winner goes home at the result screen, and its seat is taken again when
    // the room is back at two players with chips: there is a hand to deal to, so
    // the room is not waiting for people — the settled hand is the only reason
    // this seat is shown the wait, and the pot is nobody's it played for.
    const gave = leaveSeat(folded, 1)
    const joined = joinSeat(gave, 1, null)
    if (!joined.ok) throw new Error(joined.code)
    expect(canDeal(joined.game)).toBe(true)
    expect(viewFor(joined.game, 1)).toMatchObject({
      phase: 'waiting',
      handCategory: null,
      won: 0,
      delta: 0,
    })

    // The hand is still the one the seats that played it read: the seat that
    // folded is shown its own result until the next hand is dealt.
    expect(viewFor(joined.game, 0).phase).toBe('showdown')
    expect(viewFor(joined.game, 0).won).toBe(0)
  })

  it('sends a seat that sat down mid-hand the wait once that hand settles', () => {
    // A seat filled while the hand was running was dealt nothing, so the hand is
    // not its result either: the wait is where it belongs until the next deal.
    const running = startHand(table([0, 1]), lowRandom)
    const joined = joinSeat(running, 2, null)
    if (!joined.ok) throw new Error(joined.code)
    const settled = play(joined.game, 0, { action: 'fold' })
    expect(settled.phase).toBe('showdown')
    expect(viewFor(settled, 2).phase).toBe('waiting')
    expect(viewFor(settled, 0).phase).toBe('showdown')
  })
})

describe('what the table reads from a seat across it', () => {
  it('names the seats that are taken, so the ring can be drawn', () => {
    const game = startHand(table([0, 2]), lowRandom)
    expect(viewFor(game, 0).taken).toEqual([true, false, true, false, false, false, false, false, false, false])
  })

  it('gives the seat with the button the button badge', () => {
    const game = startHand(table([0, 2]), lowRandom)
    const button = game.button as number
    expect(viewFor(game, button).post).toBe('button')
    // Heads-up the button posts the small blind itself, so the other seat is the
    // one wearing the big blind.
    const other = [0, 2].find((seat) => seat !== button) as number
    expect(viewFor(game, other).post).toBe('big')
  })

  it('says whose turn it is', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    expect(viewFor(game, 0).toAct).toBe(game.toAct)
    expect(game.toAct).not.toBeNull()
  })
})

describe('the state the dealer is sent', () => {
  /** A 2/5 table with the big blind's ante of 5, as the app makes a room. */
  function anteTable(): Game {
    let game = createGame({ roomId: 'room', dealer: 'host', smallBlind: 2, bigBlind: 5, ante: 5 })
    for (const seat of [0, 1]) {
      const joined = joinSeat(game, seat, `player-${seat}`)
      if (!joined.ok) throw new Error(joined.code)
      game = joined.game
    }
    return game
  }

  it('reads the ante alone from the deal, and not the blinds in front of the seats', () => {
    // The big blind pays the ante before the blinds: the pot is the 5 from the
    // first frame of the hand, on the board and on the phones alike (issue #252).
    const game = startHand(anteTable(), lowRandom)
    expect(dealerViewFor(game).settledPot).toBe(5)
    // One figure: a blind is still in front of its seat, so neither screen counts
    // it until preflop closes (issue #290).
    expect(viewFor(game, 0).pot).toBe(5)
  })

  it('does not move while the seats are betting, and takes a street’s chips when it closes', () => {
    let game = startHand(anteTable(), lowRandom)
    // A call is chips in front of a seat, not chips settled in the middle.
    game = play(game, 0, { action: 'call' })
    expect(dealerViewFor(game).settledPot).toBe(5)
    // The big blind checking closes preflop: its chips are nobody's to call any
    // more, so the board reads them.
    game = play(game, 1, { action: 'check' })
    expect(game.awaitingReveal).toBe(true)
    expect(dealerViewFor(game).settledPot).toBe(5 + 5 + 5)
  })

  it('is empty once the pot has been paid out', () => {
    // A fold settles the hand: the chips leave the middle, and the board reads the
    // result over an empty pot (issue #252). The next hand's ante is where the
    // number comes back from.
    let game = startHand(anteTable(), lowRandom)
    game = play(game, 0, { action: 'fold' })
    expect(game.phase).toBe('showdown')
    expect(dealerViewFor(game).settledPot).toBe(0)
  })

  it('keeps the whole pot through the showdown until the hands are turned up', () => {
    // A table with a dealer that plays to a showdown, a bet and a call on every
    // street, so the chips of the street it ended on are still in front of the
    // seats when the pots are paid.
    let game = startHand(hosted([0, 1]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    game = reveal(game)
    for (let street = 0; street < 3; street += 1) {
      game = play(game, 1, { action: 'bet', amount: 100 })
      game = play(game, 0, { action: 'call' })
      if (street < 2) game = reveal(game)
    }
    expect(game.phase).toBe('showdown')
    expect(game.showdown?.revealed).toBe(false)
    // Every chip committed is in the pots — the street the hand ended on never
    // closed — and they are what the table watched go in: the board reads the
    // whole middle, and keeps it until the result is read (issue #290).
    expect(dealerViewFor(game).settledPot).toBe(20 + 20 + 100 * 2 * 3)
    // Read: the chips leave the middle, and the figure is what the screen counts
    // down from.
    expect(dealerViewFor(revealShowdown(game)).settledPot).toBe(0)
  })

  it('holds the chips of a seat that left the table mid-hand', () => {
    // A leaver's chips stay in the pots and the seat itself is dropped once they
    // are paid, so a settled pot is read off the pots rather than off the seats:
    // the board keeps what the table watched go in (issue #290).
    let game = startHand(table([0, 1, 2]), lowRandom)
    game = leaveSeat(game, 1)
    game = play(game, 0, { action: 'call' })
    game = play(game, 2, { action: 'check' })
    for (let street = 0; street < 3; street += 1) {
      game = play(game, 2, { action: 'check' })
      game = play(game, 0, { action: 'check' })
    }
    expect(game.phase).toBe('showdown')
    expect(game.showdown?.revealed).toBe(false)
    expect(playerAt(game, 1)).toBeNull()
    // The 10 the small blind left behind, the big blind's 20 and the 20 of the
    // call: 50 in the pots and 40 on the seats that are still there.
    expect(game.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(50)
    expect(dealerViewFor(game).settledPot).toBe(50)
  })

  it('is the public table, with the board it has opened and nobody’s hand', () => {    const view = dealerViewFor(startHand(hosted([0, 1]), lowRandom))
    expect(Object.keys(view).sort()).toEqual([
      'awaitingReveal',
      'bigBlind',
      'button',
      'canDeal',
      'community',
      'currentBet',
      'hand',
      'lastRaise',
      'phase',
      'players',
      'pots',
      'roomId',
      'seats',
      'settledPot',
      'smallBlind',
      'used',
      'wentToShowdown',
    ])
    expect(Object.keys(view.players[0]).sort()).toEqual([
      'allIn',
      'bet',
      'folded',
      'handCategory',
      'inHand',
      'result',
      'seat',
      'stack',
      'totalBet',
    ])
  })

  it('holds no card nobody has been shown, before the flop or after it', () => {
    let game = startHand(hosted([0, 1, 2]), lowRandom)
    // Popped from the end: 2h 9h Qh, then 3c, then 4d.
    game.deck = parseCards('4d 3c Qh 9h 2h')
    playerAt(game, 0)!.hole = parseCards('Ah Kh')
    playerAt(game, 1)!.hole = parseCards('As Ad')
    playerAt(game, 2)!.hole = parseCards('7c 2d')
    const holeCards = cardSignatures(game.players.flatMap((player) => player.hole))

    const before = dealerViewFor(game)
    expect(before.community).toEqual([])
    // A hand is named here only once the showdown has read it.
    expect(before.players.map((player) => player.handCategory)).toEqual([null, null, null])
    for (const signature of holeCards) expect(JSON.stringify(before)).not.toContain(signature)

    game = play(play(play(game, 0, { action: 'call' }), 1, { action: 'call' }), 2, { action: 'check' })
    // The betting is closed and the flop is still in the deck: this is what the
    // dealer's screen reads to offer "open", and why it has no board yet.
    expect(dealerViewFor(game)).toMatchObject({ awaitingReveal: true, community: [] })

    game = reveal(game)
    const after = dealerViewFor(game)
    expect(after.community).toEqual(game.community)
    expect(after.community).toHaveLength(3)
    // Nothing has been read yet, so there is no hand for the board to stand out.
    expect(after.used).toEqual([])
    for (const signature of holeCards) expect(JSON.stringify(after)).not.toContain(signature)
  })

  it('names the hands the showdown read, and reports the pots it paid', () => {
    let game = startHand(hosted([0, 1]), lowRandom)
    // Popped from the end: 2c, then 7d 9s 3h, then 4c.
    game.deck = parseCards('4c 3h 9s 7d 2c')
    playerAt(game, 0)!.hole = parseCards('Qh Qd')
    playerAt(game, 1)!.hole = parseCards('Kh Kd')
    game = play(play(game, 0, { action: 'allin' }), 1, { action: 'allin' })
    game = revealShowdown(reveal(reveal(reveal(game))))

    const view = dealerViewFor(game)
    // The hand nobody has been paid out of has no chips to deal to, and the board
    // still reads it: the result is the winning seat's to press on, and the room
    // gives the hand up only when that seat has gone (issue #291). The statistics
    // are the room's either way — they are read from the settle.
    expect(view.phase).toBe('showdown')
    expect(view.community).toEqual(parseCards('2c 7d 9s 3h 4c'))
    expect(view.players.map((player) => player.handCategory)).toEqual([PAIR, PAIR])
    // Both hands were read, so this is the showdown the room leaves standing for
    // the seat that won it rather than one it deals over itself.
    expect(view.wentToShowdown).toBe(true)
    expect(view.pots.map((pot) => pot.amount)).toEqual([2 * DEFAULT_STACK])
    expect(view.pots.flatMap((pot) => pot.winners)).toEqual([1])

    // The winner goes home: nobody is left to press on the result, and the board
    // is the wait rather than a hand the next player would read as theirs.
    const gone = leaveSeat(game, 1)
    expect(waitsForPeople(gone)).toBe(true)
    expect(dealerViewFor(clearHand(gone)).phase).toBe('waiting')
    expect(dealerViewFor(clearHand(gone)).community).toEqual([])
  })
})

describe('the hand the dealer’s board stands out', () => {
  /** A showdown in a room with a dealer: K K against Q Q, and the board read. */
  function read(): Game {
    let game = startHand(hosted([0, 1]), lowRandom)
    // Popped from the end: 2c, then 7d 9s 3h, then 4c.
    game.deck = parseCards('4c 3h 9s 7d 2c')
    playerAt(game, 0)!.hole = parseCards('Qh Qd')
    playerAt(game, 1)!.hole = parseCards('Kh Kd')
    game = play(play(game, 0, { action: 'allin' }), 1, { action: 'allin' })
    return revealShowdown(reveal(reveal(reveal(game))))
  }

  it('is the board cards the winning hand was made of', () => {
    const game = read()
    // The pair of kings wins, and the hand is K K with the 7, the 9 and the 4 of
    // the board: the indices of those three, and only the board's own cards.
    expect(game.pots.flatMap((pot) => pot.winners)).toEqual([1])
    expect(dealerViewFor(game).used).toEqual([1, 2, 4])
  })

  it('is nothing when a fold settled the pot, and nothing was read', () => {
    // A hand folded on the turn: four cards out, and the winner's two were never
    // turned up, so there is no hand for the board to point at — even though the
    // cards held would use some of it.
    let game = startHand(table([0, 1]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    // The flop's betting closes and the room deals the turn: four cards out.
    game = play(game, 1, { action: 'check' })
    game = play(game, 0, { action: 'check' })
    expect(game.community).toHaveLength(4)
    game = play(game, 1, { action: 'fold' })
    expect(game.phase).toBe('showdown')
    expect(game.wentToShowdown).toBe(false)
    expect(dealerViewFor(game).used).toEqual([])
  })
})
