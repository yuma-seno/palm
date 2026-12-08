import { describe, expect, it } from 'vitest'
import { act, createGame, joinSeat, playerAt, startHand, viewFor, type Game } from './engine'
import { cardSignatures, lowRandom } from './testing'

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

  it('carries no board and no other player’s chips', () => {
    let game = startHand(table([0, 1, 2]), lowRandom)
    game = play(game, 0, { action: 'call' })
    game = play(game, 1, { action: 'call' })
    game = play(game, 2, { action: 'check' })
    expect(game.community).toHaveLength(3)

    const view = viewFor(game, 0)
    const body = JSON.stringify(view)
    for (const signature of cardSignatures(game.community)) expect(body).not.toContain(signature)
    expect(Object.keys(view).sort()).toEqual([
      'actionResult',
      'bet',
      'callAmount',
      'holeCards',
      'isTurn',
      'phase',
      'roomId',
      'seat',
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
      holeCards: [],
      stack: 0,
      bet: 0,
      isTurn: false,
      callAmount: 0,
      actionResult: null,
    })

    const joined = joinSeat(game, 2, null)
    if (!joined.ok) throw new Error(joined.code)
    game = joined.game
    expect(viewFor(game, 2)).toMatchObject({ seat: 2, holeCards: [], isTurn: false })
  })
})
