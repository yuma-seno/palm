import { describe, expect, it } from 'vitest'
import { cardHeight } from '../ui/Card'
import { DESIGN_H, DESIGN_W, FOOT } from '../ui/design'
import { SQUAREST_RATIO, TALLEST_RATIO, appFrame, frameUnit } from '../ui/frame'
import { handAt, ODDS } from './peek'

/**
 * The height a frame is worth in design px: what a `y()` place and a `u()` size
 * are both measured against once the frame is drawn, and the box the bottom row
 * has to stay inside. The frame is always 390 design px across, so nothing in
 * this row can run out sideways.
 */
function column(width: number, height: number): number {
  const frame = appFrame(width, height)
  return frame.height / frameUnit(frame)
}

/**
 * Where a box of the design's `top` is drawn once it keeps the design's band
 * above the frame's bottom: the `min()` the odds card and the lifted hand are
 * both given by `fitBottom` (design.ts), worked out in the numbers it is written
 * in — `y(top)` as a share of the height, `u(DESIGN_H - top)` as a size.
 */
function fitted(top: number, inColumn: number, height = ODDS.height): number {
  return Math.min((top * inColumn) / DESIGN_H, inColumn - (height + FOOT))
}

/** The lifted pair: the odds card's place plus the design's own line below its top. */
function liftedTop(inColumn: number): number {
  return fitted(ODDS.top, inColumn) + handAt(true).top - ODDS.top
}

/** Where `y()` puts a box of the design's `top` when nothing makes it give way. */
function placed(top: number, inColumn: number): number {
  return (top * inColumn) / DESIGN_H
}

/**
 * The row of answers above the pair's two places: its top is `ACTIONS.top` and
 * its buttons 58 tall (`screens/Table.tsx`, `table/RowButton.tsx`). This is the
 * floor the pair has to stay below, because the hand is a touch surface and the
 * row behind it is live.
 */
const ROW = { top: 470, height: 58 }

/** The bottom edge of that row on a frame of this column. */
function rowFoot(inColumn: number): number {
  return placed(ROW.top, inColumn) + ROW.height
}

describe('the hand at rest', () => {
  it('is the design’s pair, centred on the screen', () => {
    // designs/111, palm-table: two 150s with 44 covered, from 67 to 323.
    expect(handAt(false)).toEqual({ card: 150, step: 106, total: 256, left: 67, top: 600 })
  })
})

describe('the hand lifted beside the odds', () => {
  it('takes whatever the odds card leaves, and no more', () => {
    // Rule 18: the odds card is at most 152 wide, the hand takes the rest. The card is 152
    // from 12, so the pair starts 8 after its right edge and stops 24 short of
    // the screen's own edge.
    const hand = handAt(true)
    expect(hand.left).toBe(ODDS.left + ODDS.width + 8)
    expect(hand.left + hand.total).toBe(390 - 24)
    expect(hand).toEqual({ card: 108, step: 86, total: 194, left: 172, top: 622 })
  })

  it('gets wider on a wider screen instead of leaving a gap', () => {
    // The width is the room that is left, not a number in the file: 20 more
    // screen is 20 more pair.
    expect(handAt(true, 430)).toEqual({ card: 128, step: 106, total: 234, left: 172, top: 622 })
  })

  it('keeps its 8 from the odds card on a narrower screen too', () => {
    // 375 and 360 are the widths a phone has before the design's own: the pair
    // follows the glass rather than the mock, so it neither meets the odds card
    // nor runs over it.
    expect(handAt(true, 375)).toEqual({ card: 100.5, step: 78.5, total: 179, left: 172, top: 622 })
    expect(handAt(true, 360)).toEqual({ card: 93, step: 71, total: 164, left: 172, top: 622 })
    for (const screen of [360, 375, 390, 430]) {
      const hand = handAt(true, screen)
      expect(hand.left - (ODDS.left + ODDS.width)).toBe(8)
      expect(hand.left + hand.total).toBe(screen - 24)
    }
  })

  it('covers 22 of the card beside it, not 44', () => {
    // Lifted, the pair is smaller — and the overlap with it — so the corner the
    // rank and the pip are read in stays uncovered (rule 18).
    const hand = handAt(true)
    expect(hand.card - hand.step).toBe(22)
    expect(handAt(false).card - handAt(false).step).toBe(44)
  })
})

/**
 * The bottom of the play screen on a frame squarer than the design's: a place is
 * a share of the frame's height and a size is not, so the row is where the two
 * come apart (issue #271).
 */
describe('the bottom row on a frame squarer than the design', () => {
  // The three shapes a frame is drawn at, the squarest first (`frame.ts`).
  const shapes = [
    { name: '3:2', width: DESIGN_W, height: DESIGN_W * SQUAREST_RATIO },
    { name: 'the design’s own 390 x 844', width: DESIGN_W, height: DESIGN_H },
    { name: '12:5', width: DESIGN_W, height: DESIGN_W * TALLEST_RATIO },
  ]

  it('holds the odds card with its last row inside the frame', () => {
    for (const shape of shapes) {
      const inColumn = column(shape.width, shape.height)
      const top = fitted(ODDS.top, inColumn)
      // Everything the card is drawn with is inside the card: seven rows from 42
      // in steps of 20 (`OddsPanel`), the last of them ending 182 in.
      expect(top).toBeGreaterThanOrEqual(0)
      expect(top + 182).toBeLessThanOrEqual(inColumn)
    }
  })

  it('gives way on the squarest frame there is, and only as far as it must', () => {
    // At 3:2 the frame's 844 is worth 585 design px. The design's place is a
    // share of that height — 420 — while the card's 188 is a size taken off the
    // width, so its bottom would land at 608, twenty-two past the frame's edge
    // with the four-of-a-kind row in it. The card gives way to 347 instead and
    // keeps the design's 50 of air under it.
    expect((ODDS.top * 585) / DESIGN_H + ODDS.height).toBeGreaterThan(585)
    expect(fitted(ODDS.top, 585)).toBe(385)
    expect(fitted(ODDS.top, 585) + ODDS.height).toBe(573)
  })

  it('holds the lifted hand inside the frame too, beside the card', () => {
    const lifted = handAt(true)
    for (const shape of shapes) {
      const inColumn = column(shape.width, shape.height)
      const shown = liftedTop(inColumn)
      expect(shown + cardHeight(lifted.card)).toBeLessThanOrEqual(inColumn)
      // Beside the card rather than on it: a frame is always 390 design px
      // across, so the row keeps the 8 the design leaves between them.
      expect(lifted.left).toBeGreaterThanOrEqual(ODDS.left + ODDS.width)
    }
    // The same two places as the card, in the design's own proportions: 363 for
    // the pair's top at 3:2, with the design's 66.48 of air under its 155.52.
    expect(liftedTop(585)).toBe(401)
    expect(liftedTop(585) + cardHeight(lifted.card)).toBeCloseTo(556.52)
  })

  it('leaves the pair at rest on the design’s own place, clear of the row of answers', () => {
    // Lifting the cards is what the odds card appears for, so lifting is what
    // gives way to the frame. The pair at rest is not lifted for anything, and
    // its box is a touch surface: brought up to the frame's bottom on 3:2 it
    // would be 341..557, against a row of answers at 325.80..383.80 — the cards
    // drawn over 74% of the buttons the thumb presses with no thumb on the
    // cards. On the design's place it stands clear of the row on every frame the
    // app draws, so it keeps the design's own 600.
    for (const shape of shapes) {
      const inColumn = column(shape.width, shape.height)
      expect(placed(handAt(false).top, inColumn)).toBeGreaterThanOrEqual(rowFoot(inColumn))
    }
    expect(placed(handAt(false).top, 585)).toBeCloseTo(415.88, 2)
    // …and the clamp on its own would put it on the row: 341..557 at 3:2, 42.8
    // into the buttons' 58 — which is why the pair at rest is not given it.
    expect(fitted(handAt(false).top, 585, cardHeight(handAt(false).card))).toBeLessThan(rowFoot(585))
  })

  it('keeps the line the design drew between the card and the pair', () => {
    // Both lifted boxes give way by the same band — the design's own 844 less
    // the frame's — so the pair is still the design's 16 below the card's top
    // and 16.48 above its bottom, on the squarest frame as on the design's.
    const card = fitted(ODDS.top, 585)
    const pair = liftedTop(585)
    expect(pair - card).toBe(handAt(true).top - ODDS.top)
    expect(card + ODDS.height - (pair + cardHeight(handAt(true).card))).toBeCloseTo(16.48, 2)
  })

  it('draws the design’s own frame exactly as the mock has it', () => {
    // 606 + 188 is inside 844 with 50 to spare, so nothing on the design's own
    // frame moves: the clamp and the design's place are the same number there.
    expect(fitted(ODDS.top, DESIGN_H)).toBe(ODDS.top)
    expect(liftedTop(DESIGN_H)).toBe(handAt(true).top)
  })
})

describe('lifting the hand on any shape of frame (issue #337)', () => {
  it.each([585, 664, 693, 844, 936])('does not jump up and keeps its foot at %i', (h) => {
    const rest = placed(handAt(false).top, h)
    const lifted = liftedTop(h)
    // The design moves the pair 22 down on lifting; no frame moves it more than 22 up.
    expect(lifted - rest).toBeGreaterThanOrEqual(-22)
    expect(fitted(ODDS.top, h) + ODDS.height).toBeLessThanOrEqual(h - FOOT)
    expect(lifted + cardHeight(handAt(true).card)).toBeLessThanOrEqual(h - FOOT)
  })
})
