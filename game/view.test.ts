import { describe, expect, it } from 'vitest'
import { act, createGame, joinSeat, playerAt, startHand, viewFor, type Game } from './engine'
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

function play(game: Game, seat: number, action: { action: 'check' | 'call' | 'fold' }): Game {
  const outcome = act(game, seat, action)
  if (!outcome.ok) throw new Error(`seat ${seat} ${action.action}: ${outcome.code}`)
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
      'bet',
      'bigBlind',
      'callAmount',
      'community',
      'delta',
      'handName',
      'holeCards',
      'isTurn',
      'minBet',
      'phase',
      'roomId',
      'seat',
      'seats',
      'smallBlind',
      'stack',
    ])
  })

  it('tells each player whether it is their turn and what a call costs', () => {
    const game = startHand(table([0, 1, 2]), lowRandom)
    expect(viewFor(game, 0)).toMatchObject({ seat: 0, isTurn: true, callAmount: 20, bet: 0 })
    expect(viewFor(game, 1)).toMatchObject({ seat: 1, isTurn: false, callAmount: 10, bet: 10 })
    expect(viewFor(game, 2)).toMatchObject({ seat: 2, isTurn: false, callAmount: 0, bet: 20 })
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
      seats: 9,
      holeCards: [],
      community: [],
      stack: 0,
      bet: 0,
      isTurn: false,
      callAmount: 0,
      minBet: 0,
      smallBlind: 10,
      bigBlind: 20,
      actionResult: null,
      handName: null,
      delta: 0,
    })

    const joined = joinSeat(game, 2, null)
    if (!joined.ok) throw new Error(joined.code)
    game = joined.game
    expect(viewFor(game, 2)).toMatchObject({ seat: 2, holeCards: [], isTurn: false })
  })

  it('says how big the table is, so a player knows when it is full', () => {
    const game = createGame({ roomId: 'room', seats: 4 })
    expect(viewFor(game, null).seats).toBe(4)
  })
})

describe('the showdown a client is sent', () => {
  /** Two players, the cards forced: seat 0 flushes and seat 1 holds a pair. */
  function toShowdown(): Game {
    let game = startHand(table([0, 1]), lowRandom)
    // Popped from the end: 2h 9h Qh, then 3c, then 4d.
    game.deck = parseCards('4d 3c Qh 9h 2h')
    playerAt(game, 0)!.hole = parseCards('Ah Kh')
    playerAt(game, 1)!.hole = parseCards('As Ad')
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'check' })
    for (let street = 0; street < 3; street += 1) {
      game = play(game, 1, { action: 'check' })
      game = play(game, 0, { action: 'check' })
    }
    return game
  }

  it('names your own hand, and nobody else’s', () => {
    const game = toShowdown()
    expect(game.phase).toBe('showdown')
    expect(viewFor(game, 0).handName).toBe('フラッシュ')
    expect(viewFor(game, 1).handName).toBe('ワンペア')
    expect(viewFor(game, null).handName).toBeNull()
  })

  it('measures what the hand did to your stack, and only yours', () => {
    const game = toShowdown()
    expect(viewFor(game, 0).delta).toBe(20)
    expect(viewFor(game, 1).delta).toBe(-20)
    expect(viewFor(game, 0).stack).toBe(2020)
  })

  it('has no hand to name when everyone else folded', () => {
    let game = startHand(table([0, 1]), lowRandom)
    game = play(game, 0, { action: 'fold' })
    expect(game.phase).toBe('showdown')
    expect(viewFor(game, 0).handName).toBeNull()
    expect(viewFor(game, 1).handName).toBeNull()
    expect(viewFor(game, 0).delta).toBe(-10)
    expect(viewFor(game, 1).delta).toBe(10)
  })
})
