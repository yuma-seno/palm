import { describe, expect, it } from 'vitest'
import { dealerMove } from './dealerMove'

describe('the dealer’s moves on a screen', () => {
  it('offers nothing to a player who is not the room’s dealer', () => {
    // `ClientState.dealer` is null for every other seat, whatever the table is
    // doing: those screens carry no deal and no reveal at all.
    expect(dealerMove(null, 'waiting')).toBeNull()
    expect(dealerMove(null, 'flop')).toBeNull()
    expect(dealerMove(null, 'showdown')).toBeNull()
  })

  it('offers the deal while nobody is playing a hand', () => {
    expect(dealerMove({ canDeal: true, canReveal: false }, 'waiting')).toEqual({
      move: 'deal',
      label: '配る',
    })
    expect(dealerMove({ canDeal: true, canReveal: false }, 'showdown')).toEqual({
      move: 'deal',
      label: '次のハンドを配る',
    })
  })

  it('offers the reveal once the betting has closed', () => {
    for (const phase of ['preflop', 'flop', 'turn', 'river'] as const) {
      expect(dealerMove({ canDeal: false, canReveal: true }, phase)).toEqual({
        move: 'reveal',
        label: '場を開く',
      })
    }
  })

  it('opens the street before dealing past it', () => {
    // The two never arrive together, and if they did the hand on the table is
    // the one that is still owed a card.
    expect(dealerMove({ canDeal: true, canReveal: true }, 'flop')).toMatchObject({
      move: 'reveal',
    })
  })

  it('offers nothing while the table is waiting for a player', () => {
    expect(dealerMove({ canDeal: false, canReveal: false }, 'waiting')).toBeNull()
  })
})
