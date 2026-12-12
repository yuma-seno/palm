import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { Dealer } from './Dealer'
import type { DealerState } from '../game'

/**
 * A board read from across the table, in the box the dealer's screen lies in.
 * The state is the one the dev gallery draws: a turn opened, four cards out.
 */
const state: DealerState = {
  roomId: '7QF2',
  phase: 'turn',
  seats: 6,
  hand: 12,
  button: 2,
  community: [
    { rank: 10, suit: 's' },
    { rank: 11, suit: 'h' },
    { rank: 2, suit: 'd' },
    { rank: 14, suit: 'c' },
  ],
  awaitingReveal: true,
  currentBet: 250,
  lastRaise: 250,
  pot: 4300,
  pots: [],
  smallBlind: 25,
  bigBlind: 50,
  canDeal: false,
  wentToShowdown: false,
  players: [],
}

const noop = () => undefined

const render = (dealer: DealerState) =>
  renderToStaticMarkup(
    createElement(Dealer, {
      code: '7QF2',
      state: dealer,
      connection: 'open',
      error: null,
      onDeal: noop,
      onReveal: noop,
      onLeave: noop,
    }),
  )

// The board's box is measured from the viewport, and a screen drawn on the
// server has none: these are the two numbers a phone lying on the table has.
beforeAll(() => {
  vi.stubGlobal('window', {
    innerWidth: 844,
    innerHeight: 390,
    location: { origin: 'https://palm.test' },
    addEventListener: noop,
    removeEventListener: noop,
  })
})
afterAll(() => vi.unstubAllGlobals())

/**
 * The dealer's board is the row a player's phone draws — five slots, the cards
 * out, the rest dashed — on the box this screen lies in. Nothing stands out of
 * it, because the room tells this screen the board and no hand.
 */
describe('the dealer’s board', () => {
  it('draws the five slots, with the cards out and the rest dashed', () => {
    const markup = render(state)
    expect(markup.match(/<svg width="118"/g)).toHaveLength(4)
    expect(markup.match(/border:1px dashed/g)).toHaveLength(1)
  })

  it('keeps the slots before the cards come', () => {
    expect(render({ ...state, community: [] }).match(/border:1px dashed/g)).toHaveLength(5)
  })

  it('stands nothing out of the row: this screen is told no hand', () => {
    expect(render(state)).not.toContain('translateY')
  })
})
