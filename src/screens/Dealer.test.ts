import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { BOARD_X, CARD_GAP, CARD_W, CARD_Y, Dealer } from './Dealer'
import { CARD_RATIO } from '../dealerBoard'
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
  used: [],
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

const render = (dealer: DealerState | null) =>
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
const landscape = {
  innerWidth: 844,
  innerHeight: 390,
  location: { origin: 'https://palm.test' },
  addEventListener: noop,
  removeEventListener: noop,
}
// …and the two a phone held upright has, its board turned into them.
const upright = { ...landscape, innerWidth: 390, innerHeight: 844 }

beforeAll(() => vi.stubGlobal('window', landscape))
afterAll(() => vi.unstubAllGlobals())

/**
 * The dealer's board is the row a player's phone draws — five slots, the cards
 * out, the rest dashed — on the box this screen lies in. Nothing stands out of it
 * until a showdown reads the winning hand; then the board cards that hand was
 * made of do, and only those.
 */
describe('the dealer’s board', () => {
  it('draws the five slots, with the cards out and the rest dashed', () => {
    const markup = render(state)
    expect(markup.match(/<svg width="140"/g)).toHaveLength(4)
    expect(markup.match(/border:1px dashed/g)).toHaveLength(1)
  })

  it('keeps the slots before the cards come', () => {
    expect(render({ ...state, community: [] }).match(/border:1px dashed/g)).toHaveLength(5)
  })

  it('keeps the row flat while no hand has been read', () => {
    expect(render(state)).not.toContain('translateY')
  })

  it('stands out the slots the winning hand was made of', () => {
    // The room sends the board's own indices, worked out where it holds the cards
    // (`DealerState.used`): the two of this board of four, in their own slots.
    const markup = render({ ...state, phase: 'showdown', wentToShowdown: true, used: [1, 3] })
    const lifted = markup.split('<div').filter((tag) => tag.includes('translateY(-8px)'))
    expect(lifted).toHaveLength(2)
    // Slot 1 and slot 3, in the box's own measure: 48 + 152 and 48 + 3 × 152.
    expect(lifted[0]).toContain('left:calc(100% / 844 * 200)')
    expect(lifted[1]).toContain('left:calc(100% / 844 * 504)')
  })
})

/**
 * The board has 844×390 of design px to itself, and the row of five shares it
 * with the pot above and the move pill below. The cards fill the band between
 * the two, so these are the bounds that band sets: a margin at each end of the
 * box, and a card that ends before the pill starts.
 */
describe('the room the cards have', () => {
  it('centres the five, a margin at each end', () => {
    expect(BOARD_X * 2 + 5 * CARD_W + 4 * CARD_GAP).toBe(844)
    expect(BOARD_X).toBeGreaterThan(0)
  })

  it('ends them clear of the move pill, and starts them under the pot', () => {
    // The pill is 44 high and 6 off the box's bottom; the pot's number is drawn
    // at the box's 56 and is 58 high.
    expect(CARD_Y + CARD_W * CARD_RATIO).toBeLessThan(390 - 6 - 44)
    expect(CARD_Y).toBeGreaterThanOrEqual(56 + 58)
  })
})

/**
 * Upright, the board lies landscape in a box with the viewport's two sides
 * swapped, and that box is pinned to the glass. The glass is the whole viewport
 * and not a screen with the notch's inset at its top (`.glass` in app.css), so
 * the middle the board turns about is the middle of the phone. The browser is
 * where the shift would show; what is pinned here is what it is given.
 */
describe('the box the board lies in', () => {
  it('is pinned to the glass when the phone is upright', () => {
    vi.stubGlobal('window', upright)
    try {
      const markup = render(state)
      const root = markup.slice(0, markup.indexOf('>') + 1)
      expect(root).toMatch(/class="[^"]*\bglass\b/)
      expect(root).toContain('position:fixed')
      expect(root).toContain('width:844px')
      expect(root).toContain('height:390px')
    } finally {
      vi.stubGlobal('window', landscape)
    }
  })
})

/**
 * The card the code is drawn on is the code plus a fixed band round it — 150
 * round 参加コード's 122, 56 round the 44 in the hand's corner — rather than a
 * share of the board, which comes out narrower than the 122 on a small phone and
 * wider than the design's band on a large screen.
 */
describe('the card the code is drawn on', () => {
  const waitAt = (width: number, height: number) => {
    vi.stubGlobal('window', { ...landscape, innerWidth: width, innerHeight: height })
    try {
      return render(null)
    } finally {
      vi.stubGlobal('window', landscape)
    }
  }

  it('keeps the code inside it on a phone too small for the design’s box', () => {
    // Upright, and turned into a box 667 wide where the design drew 844.
    expect(waitAt(375, 667)).toContain('width:150px;height:150px')
  })

  it('adds no more than that band on a screen larger than the design’s box', () => {
    expect(waitAt(1280, 720)).toContain('width:150px;height:150px')
  })

  it('leaves the hand’s corner card the same band round its code', () => {
    expect(render(state)).toContain('width:56px;height:56px')
  })
})
