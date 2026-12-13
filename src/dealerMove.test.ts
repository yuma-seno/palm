import { describe, expect, it } from 'vitest'
import { dealerMove } from './dealerMove'

describe('the dealer’s move on a screen', () => {
  it('offers nothing to a seat the room gives no moves to', () => {
    // `ClientState.dealer` is null for every seat the room offers nothing to,
    // whatever the table is doing: those screens carry no deal.
    expect(dealerMove(null, 'waiting')).toBeNull()
    expect(dealerMove(null, 'flop')).toBeNull()
    expect(dealerMove(null, 'showdown')).toBeNull()
  })

  it('offers the deal while nobody is playing a hand', () => {
    expect(dealerMove({ canDeal: true }, 'waiting')).toEqual({
      move: 'deal',
      label: '配る',
    })
    expect(dealerMove({ canDeal: true }, 'showdown')).toEqual({
      move: 'deal',
      label: '次のハンドを配る',
    })
  })

  it('offers nothing while a hand could not be dealt', () => {
    expect(dealerMove({ canDeal: false }, 'waiting')).toBeNull()
  })

  it('offers no street to open on any phase', () => {
    // Issue #252, second round: the room opens every closed street itself, so a
    // seat is never offered one — the only word this screen has is the deal.
    for (const phase of ['preflop', 'flop', 'turn', 'river'] as const) {
      expect(dealerMove({ canDeal: true }, phase)).toEqual({ move: 'deal', label: '配る' })
    }
  })
})
