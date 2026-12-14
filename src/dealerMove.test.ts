import { describe, expect, it } from 'vitest'
import i18next from 'i18next'
import { dealerMove } from './dealerMove'
import { ja } from './i18n/locales/ja'
import { speak } from './i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

/** The dictionary, with the language the file below reads it in. */
const t = i18next.t.bind(i18next)

describe('the dealer’s move on a screen', () => {
  it('offers nothing to a seat the room gives no moves to', () => {
    // `ClientState.dealer` is null for every seat the room offers nothing to,
    // whatever the table is doing: those screens carry no deal.
    expect(dealerMove(null, 0, t)).toBeNull()
    expect(dealerMove(null, 4, t)).toBeNull()
  })

  it('offers the deal, named for the hand it deals', () => {
    // The first hand of a room with no dealer is a seat's "deal"; the hand a
    // showdown left standing is the press its winner holds, and the word says
    // which — the seat holding it can be on the wait screen rather than the
    // result (issue #260), so the screen's phase cannot say it.
    expect(dealerMove({ canDeal: true }, 0, t)).toEqual({ move: 'deal', label: ja.deal.first })
    expect(dealerMove({ canDeal: true }, 1, t)).toEqual({
      move: 'deal',
      label: ja.deal.nextHand,
    })
  })

  it('says carry on at the result, where the press is the way on from it', () => {
    // The result screen is read, not waited on: the same deal is the next hand,
    // and the word there is the one the table says to carry on with.
    expect(dealerMove({ canDeal: true }, 1, t, 'result')).toEqual({
      move: 'deal',
      label: ja.deal.carryOn,
    })
    expect(dealerMove({ canDeal: true }, 1, t, 'wait')).toEqual({
      move: 'deal',
      label: ja.deal.nextHand,
    })
  })

  it('offers nothing while a hand could not be dealt', () => {
    expect(dealerMove({ canDeal: false }, 0, t)).toBeNull()
    expect(dealerMove({ canDeal: false }, 3, t)).toBeNull()
  })

  it('offers no street to open, whatever the room has played', () => {
    // Issue #252, second round: the room opens every closed street itself, so a
    // seat is never offered one — the only word this screen has is the deal.
    for (const hand of [0, 2, 9]) expect(dealerMove({ canDeal: true }, hand, t)?.move).toBe('deal')
  })
})
