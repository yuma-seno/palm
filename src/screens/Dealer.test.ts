import i18next from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BOARD_X, CARD_GAP, CARD_W, CARD_Y, Dealer, DealerClosed } from './Dealer'
import { BOARD_W, CARD_RATIO, boardBox } from '../dealerBoard'
import { FrameContext } from '../ui/Stage'
import { DESIGN_FRAME, appFrame, frameUnit } from '../ui/frame'
import type { Frame } from '../ui/frame'
import type { DealerState } from '../game'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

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
  settledPot: 4300,
  pots: [],
  smallBlind: 25,
  bigBlind: 50,
  canDeal: false,
  wentToShowdown: false,
  players: [],
}

const noop = () => undefined

/** One design px of the board this screen draws, on the frame it is given. */
const boardUnit = (frame: Frame) => boardBox(frame.width, frame.height).width / BOARD_W

/** The screen as it is drawn in a frame: the box `Stage` would have given it. */
const render = (dealer: DealerState | null, frame: Frame = DESIGN_FRAME) =>
  renderToStaticMarkup(
    createElement(
      FrameContext.Provider,
      { value: frame },
      createElement(Dealer, {
        code: '7QF2',
        state: dealer,
        connection: 'open',
        error: null,
        onDeal: noop,
        onLeave: noop,
      }),
    ),
  )

/**
 * The board of a room that is no longer there: the screen a closed table leaves
 * (issue #238), in the same frame the board is drawn in.
 */
const renderClosed = (frame: Frame = DESIGN_FRAME) =>
  renderToStaticMarkup(
    createElement(
      FrameContext.Provider,
      { value: frame },
      createElement(DealerClosed, { onHome: noop }),
    ),
  )

/**
 * The wait a board falls back to once a hand has left one player at the table
 * (issue #238): the room's code and QR, and the room's own count under them, in
 * the words a phone in a room with no board uses (`SeatWait`).
 */
const oneLeft: DealerState = {
  ...state,
  phase: 'waiting',
  community: [],
  pots: [],
  settledPot: 0,
  canDeal: false,
  players: [
    {
      seat: 0,
      stack: 900,
      bet: 0,
      totalBet: 0,
      inHand: false,
      folded: false,
      allIn: false,
      result: null,
      handCategory: null,
    },
  ],
}

// A screen drawn on the server has no window to read a board out of: the address
// the QR carries is the one thing it needs.
Object.assign(globalThis, { window: { location: { origin: 'https://palm.test' } } })

/**
 * The dealer's board is the row a player's phone draws — five slots, the cards
 * out, the rest dashed — on the box this screen lies in. Nothing stands out of it
 * until a showdown reads the winning hand; then the board cards that hand was
 * made of do, and only those.
 */
describe('the dealer’s board', () => {
  it('draws the five slots, with the cards out and the rest dashed', () => {
    const markup = render(state)
    expect(markup).toContain('border:1px dashed')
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
    const lifted = markup.split('<div').filter((tag) => tag.includes('translateY(calc(var(--u) * -8))'))
    expect(lifted).toHaveLength(2)
    // Slot 1 and slot 3, in the box's own measure: 48 + 152 and 48 + 3 × 152.
    expect(lifted[0]).toContain('left:calc(100% / 844 * 200)')
    expect(lifted[1]).toContain('left:calc(100% / 844 * 504)')
  })
})

/**
 * The board holds one press (issue #252): the room's first hand, and only while
 * that hand is still to be dealt. The street the betting closes is opened by the
 * room's own timer, and the hand a showdown leaves standing belongs to the seat
 * that won it, so nothing else here is a press — the rest of the board is what
 * the table reads it for, the pot and the cards.
 */
describe('what the board offers to press', () => {
  it('opens no street by hand', () => {
    // The board presses one thing and nothing else: the deal.
    expect(render(state)).not.toContain(ja.showdown.open)
  })

  it('deals the room’s first hand and nothing else', () => {
    // Issue #252: the room deals none of its own before somebody asks, and with a
    // dealer there is no seat to ask from — so the wait carries the one press the
    // board holds.
    const waiting = render({ ...state, phase: 'waiting', hand: 0, community: [], canDeal: true, players: [] })
    expect(waiting).toContain(ja.deal.first)

    // Nothing to deal to yet: one player, or two without chips, is no hand.
    const alone = render({ ...state, phase: 'waiting', hand: 0, canDeal: false, players: [] })
    expect(alone).not.toContain(ja.deal.first)

    // And the press is gone for good once the play has begun: the hands after it
    // are the room's or the winning seat's, never the board's.
    const playing = render({ ...state, phase: 'flop', hand: 1, canDeal: true })
    expect(playing).not.toContain(ja.deal.first)
    expect(playing).not.toContain(ja.deal.nextHand)
  })

  it('deals no hand once it is in play, whatever the queue of them', () => {
    const played = render({ ...state, phase: 'showdown', hand: 3, canDeal: true })
    expect(played).not.toContain(ja.deal.first)
  })
})

/**
 * The board has 844×390 of design px to itself, and the row of five shares it
 * with the pot above and the way out on the bottom edge. The cards fill the band
 * between the two, so these are the bounds that band sets: a margin at each end
 * of the box, and a card that ends before the corner's line starts.
 */
describe('the room the cards have', () => {
  it('centres the five, a margin at each end', () => {
    expect(BOARD_X * 2 + 5 * CARD_W + 4 * CARD_GAP).toBe(844)
    expect(BOARD_X).toBeGreaterThan(0)
  })

  it('ends them clear of the way out, and starts them under the pot', () => {
    // The way out is one line of 13 on the box's bottom edge (`CORNER`), and the
    // pot's number is drawn at the box's 56 and is 58 high.
    const CORNER_LINE = 13
    expect(CARD_Y + CARD_W * CARD_RATIO).toBeLessThan(390 - CORNER_LINE)
    expect(CARD_Y).toBeGreaterThanOrEqual(56 + 58)
  })

  it('draws a card and its slot in the same design px, on any frame', () => {
    // The board's box keeps the design's 844 x 390, so it has a measure of its
    // own — one design px of the board, which the screen writes as `--u`: a card
    // is CARD_W of them wide and its slot is placed CARD_W + CARD_GAP from the
    // last in the same measure. The frame's own unit is a different size on a
    // frame that is not the design's shape (320x568 is 1.78, not 2.16), and a
    // board drawn at that unit would put a card's width and its slot on two
    // scales: 152 apart with cards 118.8 wide, gaps of 33 where the design has
    // 12.
    const small = appFrame(320, 568)
    const box = boardBox(small.width, small.height)
    const unit = box.width / BOARD_W
    expect(unit).not.toBeCloseTo(frameUnit(small))
    expect(render(state, small)).toContain(`--u:${unit}px`)
    expect(render(state, small)).toContain(`<svg width="${CARD_W * unit}"`)
  })
})

/**
 * The board lies landscape in the glass whatever the glass is. The frame this
 * screen is drawn in is a phone held upright — turned on a glass that is
 * landscape — so the board's own quarter turn is the other way there, and the
 * two add up to none.
 */
describe('the box the board lies in', () => {
  it('is the frame’s two sides swapped, pinned and turned, on an upright glass', () => {
    const markup = render(state, appFrame(390, 844))
    const root = markup.slice(0, markup.indexOf('>') + 1)
    expect(root).toMatch(/class="[^"]*\bglass\b/)
    expect(root).toContain('position:fixed')
    expect(root).toContain('width:844px')
    expect(root).toContain('height:390px')
    expect(root).toContain('rotate(90deg)')
  })

  it('turns the other way when the frame is already turned', () => {
    // 844x390 is the frame of a phone held sideways: the board's quarter turn
    // goes back the way it came and the cards lie upright in the glass.
    const markup = render(state, appFrame(844, 390))
    const root = markup.slice(0, markup.indexOf('>') + 1)
    expect(root).toContain('width:844px')
    expect(root).toContain('height:390px')
    expect(root).toContain('rotate(-90deg)')
  })
})

describe('the wait a board falls back to', () => {
  it('is the room’s code, its QR, and how many are sitting', () => {
    const markup = render(oneLeft)
    expect(markup).toContain(ja.join.codeLabel)
    expect(markup).toContain(i18next.t('dealer.seated', { seated: 1 }))
    // The line under it that restated the room's own rule is gone (issue #249):
    // how many are sitting is what the board has to say.
    expect(markup).not.toContain(ja.wait.missing.split('{{rest}}')[1])
  })

  it('has no hand on it, and nothing to press', () => {
    const markup = render(oneLeft)
    expect(markup).not.toContain(ja.table.pot)
    expect(markup.match(/<svg width="140"/g)).toBeNull()
    // Nothing can be dealt to one player, and the board says nothing about it:
    // the deal is the room's own, and the count above is what it tells the room.
    expect(markup).not.toContain(ja.deal.first)
  })

  it('counts the seats it is sent, not a full table', () => {
    expect(render({ ...oneLeft, players: [] })).toContain(i18next.t('dealer.seated', { seated: 0 }))
    const two = [{ ...oneLeft.players[0] }, { ...oneLeft.players[0], seat: 1 }]
    expect(render({ ...oneLeft, players: two })).toContain(i18next.t('dealer.seated', { seated: 2 }))
  })
})

/**
 * A table that is no longer there is one sentence and one button: the code, the
 * cards and the pot are all false, so none of them is drawn (issue #238).
 */
describe('the board of a closed table', () => {
  it('says the table is over, in the words a player is given', () => {
    expect(renderClosed()).toContain(ja.roomClosed.title)
    expect(renderClosed()).toContain(ja.roomClosed.dealerNote)
  })

  it('offers home and nothing else', () => {
    const markup = renderClosed()
    expect(markup).toContain(ja.common.home)
    expect(markup).not.toContain(ja.join.codeLabel)
    expect(markup).not.toContain('7QF2')
    expect(markup).not.toContain(ja.table.pot)
    expect(markup).not.toContain(ja.leave.close)
  })

  it('draws itself in the board’s measure, not the frame’s', () => {
    // The screen is the board's box, as the board itself is, so one design px of
    // it is the board's: 0.67 of a 320 phone's glass where the frame's is 0.82,
    // and 0.71 of a square window's where the frame's is 1.03. A screen that left
    // `--u` to `Stage` drew its sentence up to 44% larger than the board it
    // replaces, and no screenshot at the design's own frame could show it.
    // The two measures agree only where the frame is taller than the board's own
    // 844:390 — a 375x900 window is width-limited as the board is — so the
    // glasses to test are the ones squarer than it.
    for (const [width, height] of [[320, 568], [500, 800], [600, 600]]) {
      const frame = appFrame(width, height)
      const unit = boardUnit(frame)
      expect(unit, `${width}x${height}`).not.toBeCloseTo(frameUnit(frame))
      expect(renderClosed(frame), `${width}x${height}`).toContain(`--u:${unit}px`)
    }
  })
})

/**
 * The card the code is drawn on is the code plus a fixed band round it — 150
 * round the room-code label's 122, 56 round the 44 in the hand's corner — in design px of
 * the board rather than as a share of it, which comes out narrower than the 122
 * on a small phone and wider than the design's band on a large screen. Both the
 * card and the code on it are drawn at the frame's scale, so the band round the
 * code is the band whatever size the screen is.
 */
describe('the card the code is drawn on', () => {
  const waiting: DealerState = { ...state, phase: 'waiting', hand: 0, community: [], canDeal: true, players: [] }

  it('keeps the code inside a card of the design’s band', () => {
    // 122 of code and 14 a side of card: the card is drawn round the code rather
    // than from a share of the board (the QR itself is a picture and needs a
    // browser to draw it, so what is asserted here is the card it goes on).
    const markup = render(null)
    expect(markup).toContain('width:150px;height:150px')
    expect(122 + 14 * 2).toBe(150)
  })

  it('scales the card and the code on it together, on any frame', () => {
    // The smallest glass the screen has to hold: 320x568 is squarer than the
    // design, so the frame is the whole of it (see `appFrame`) and the board laid
    // in that frame is worth 0.67 of the glass's per design px.
    const unit = boardUnit(appFrame(320, 568))
    const qrCard = 122 + 14 * 2
    const markup = render(waiting, appFrame(320, 568))
    expect(markup).toContain(`width:${qrCard * unit}px;height:${qrCard * unit}px`)
    // The card is smaller than the design's, and the code on it is smaller by
    // the same fraction: 122 design px of it are what the card holds.
    expect(qrCard * unit).toBeLessThan(qrCard)
    expect((122 * unit) / (qrCard * unit)).toBeCloseTo(122 / qrCard)
  })

  it('leaves the hand’s corner card the same band round its code', () => {
    // 44 of code and 6 a side: the same rule at the corner's size.
    expect(render(state)).toContain('width:56px;height:56px')
    expect(44 + 6 * 2).toBe(56)
  })
})

/**
 * Nothing on this screen is a fixed px: every size is a multiple of the frame's
 * own design px (`u()` in ui/design.ts), so the picture is the same picture at
 * every size and in either orientation. A px left in would be a part that does
 * not move when the rest of the screen does.
 */
/**
 * A length the screen sets in CSS px rather than as a multiple of the frame's
 * design px. A font size is only the one that is easiest to notice: a gap, a
 * padding and a line box are lengths too, and a line box left at 28 sits its word
 * low in a box that has shrunk.
 *
 * Widths and heights are left out: the two that are px by construction are the
 * box the board lies in, which is the frame's own two sides, and the slot of an
 * empty one, which is the measured card — the card's own size is asserted above,
 * and the QR plate's own in `SeatWait.test.ts`.
 */
const FIXED_PX = /(?:font-size|line-height|gap|padding|margin|letter-spacing)[a-z-]*:[^;"]*\dpx/

describe('the sizes on the dealer’s screen', () => {
  it('are all multiples of one design px of the frame', () => {
    // Nothing on the screen is a length in px — not a word, not a card, not a gap.
    // The card faces draw their rank in the units of their own viewBox, which is
    // the card's size, not the screen's; a border is a hairline and stays one; and
    // the box the board is drawn in is the frame's own two sides, which is px in
    // the frame's own measure (`the box the board lies in` above).
    for (const markup of [render(state), render(oneLeft), render(null), renderClosed()]) {
      expect(markup).not.toMatch(FIXED_PX)
    }
    // The code the room is joined by on the waiting screen, and the pot on the
    // board: the two numbers this screen is read for, both a multiple of it.
    const waiting = render(null)
    expect(waiting).toContain('font-size:calc(var(--u) * 64)')
    expect(waiting).toContain('font-size:calc(var(--u) * 9.5)')
    expect(render(state)).toContain('font-size:calc(var(--u) * 58)')
  })
})
