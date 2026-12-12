import { describe, expect, it } from 'vitest'
import {
  createGame,
  joinSeat,
  startHand,
  act,
  viewFor,
  revealStreet,
  type Game,
} from '../game/engine'

function table(): Game {
  let game = createGame({ roomId: 'r' })
  for (const seat of [0, 1, 2]) {
    const r = joinSeat(game, seat, `p${seat}`)
    if (!r.ok) throw new Error('join failed')
    game = r.game
  }
  return startHand(game, () => 0)
}

describe('repro: bet turn then check comes back', () => {
  it('after a bet, the bettor should not be asked again', () => {
    const game = table()
    const v = viewFor(game, null)
    console.log('toAct', game.toAct, 'button', game.button, 'blinds', game.blinds, 'currentBet', game.currentBet)
    // find the player whose turn it is and have them bet
    const seat = game.toAct!
    const bettor = game.players.find(p => p.seat === seat)!
    const after = act(game, seat, { action: 'bet', amount: game.bigBlind * 2 })
    if (!after.ok) throw new Error('bet failed: ' + after.code)
    console.log('after bet: toAct', after.game.toAct, 'currentBet', after.game.currentBet)
    expect(after.game.toAct).not.toBe(seat)
    // everyone else calls
    let g = after.game
    while (g.toAct !== null && g.toAct !== seat) {
      const r = act(g, g.toAct, { action: 'call' })
      if (!r.ok) throw new Error('call failed: ' + r.code)
      g = r.game
      console.log('after call: toAct', g.toAct)
    }
    console.log('final toAct', g.toAct, 'phase', g.phase)
    expect(g.toAct).not.toBe(seat)
  })
})

describe('repro: game ends before river', () => {
  it('dealerless room should reach river before showdown', () => {
    let game = table()
    // everyone calls preflop, streets should auto-open (dealerless: dealer null)
    let guard = 0
    while ((game.phase !== 'river' && game.phase !== 'showdown') && guard++ < 20) {
      while (game.toAct !== null) {
        const r = act(game, game.toAct, { action: game.players.find(p => p.seat === game.toAct)!.bet >= game.currentBet ? 'check' : 'call' })
      if (game.phase === 'river' || game.phase === 'showdown') break
      const r = revealStreet(game)
      if (!r.ok) throw new Error('reveal failed ' + r.code)
      game = r.game
      console.log('revealed ->', game.phase, 'community', game.community.length)
    }
    expect(game.community.length).toBe(5)
  })
})
