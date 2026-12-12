import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseCards } from '../../game/testing'
import { CARD_RATIO } from '../dealerBoard'
import { Board, rowOf, stackedRows } from './Board'
import { DESIGN_H, DESIGN_W } from './design'

const LIFT = 'translateY(-8px)'

/** A board drawn on a 390px phone, with the measure readable in the markup. */
const board = (cards: string, used: number[] = []) =>
  renderToStaticMarkup(
    createElement(Board, {
      cards: parseCards(cards),
      used,
      width: 62,
      top: 'top',
      place: (index: number) => `x${24 + index * 70}`,
    }),
  )

describe('the board', () => {
  it('keeps five slots before the cards come, so the row never moves', () => {
    const markup = board('As Ks')
    expect(markup.match(/border:1px dashed/g)).toHaveLength(3)
    // The five slots are one step apart: 62 of card and 8 of air.
    for (const slot of [24, 94, 164, 234, 304]) expect(markup).toContain(`left:x${slot}`)
  })

  it('stands the cards a hand used out of the row, and only those', () => {
    const markup = board('As Ks Qs', [1])
    expect(markup.split(LIFT)).toHaveLength(2)
    // The one standing out is the second slot.
    const lifted = markup.split('<div').find((tag) => tag.includes(LIFT)) as string
    expect(lifted).toContain('left:x94')
  })

  it('draws a board nobody has read flat', () => {
    expect(board('As Ks Qs')).not.toContain(LIFT)
  })
})

/** The row on a phone `screen` px wide, placed as the table places it: from the margin, in px. */
const rowOn = (screen: number) => {
  const margin = (screen * 24) / DESIGN_W
  const { card, step } = rowOf(screen - margin * 2, 8)
  const slots = [0, 1, 2, 3, 4].map((index) => margin + index * step)
  return { card, step, slots, margin }
}

describe('the row of five on a phone', () => {
  it('gives a 390 phone the design’s 62 a card, eight apart', () => {
    // 342 between the 24 margins, which is 5×62 + 4×8.
    expect(rowOf(342, 8)).toEqual({ card: 62, step: 70 })
  })

  it('keeps the two margins equal and the air at eight on a 360 phone', () => {
    const { card, step, slots, margin } = rowOn(360)
    expect(card).toBeCloseTo(56.74, 2)
    expect(step - card).toBeCloseTo(8, 6)
    expect(slots.map((at) => +at.toFixed(2))).toEqual([22.15, 86.89, 151.63, 216.37, 281.11])
    // The last card ends where the right margin begins.
    expect(slots[4] + card).toBeCloseTo(360 - margin, 6)
  })

  it('keeps the two margins equal and the air at eight on a 375 phone', () => {
    // The width the showdown drew its board at until it took this measure: a 62
    // card placed by a share of the screen put the last one 2.4px past the right
    // margin, and two of them 4.6px into each other at 320.
    const { card, step, slots, margin } = rowOn(375)
    expect(card).toBeCloseTo(59.37, 2)
    expect(step - card).toBeCloseTo(8, 6)
    expect(slots[4] + card).toBeCloseTo(375 - margin, 6)
    expect((375 / DESIGN_W) * 304 + 62).toBeGreaterThan(375 - margin)
  })

  it('keeps the air at eight on a 428 phone as well', () => {
    const { card, step, slots, margin } = rowOn(428)
    expect(card).toBeCloseTo(68.66, 2)
    expect(step - card).toBeCloseTo(8, 6)
    expect(slots[4] + card).toBeCloseTo(428 - margin, 6)
    // Pinned at the design's 62 and placed by a share of the screen, a 428 phone
    // spaced the five 14.8 apart and left 32.4 on the right against 26.3 left.
  })
})

/**
 * The two rows the showdown stacks — the board and the seat's own pair under it —
 * are a px measure hanging on shares of the screen, so the drawing alone puts
 * them into each other on anything shorter than the 390×844 frame it was drawn
 * on. The rows are sized to the screen they are drawn on instead: what is pinned
 * here is that both are on it, on the phones a phone has, and that the drawing
 * stands where it can.
 */
describe('the rows the showdown stacks', () => {
  /** The grid the showdown draws: the board at 306, the pair at 400, 148 across. */
  const GRID = { top: 306, below: 400, wide: 148, width: 62, gap: 8 }

  /** The room the 24 margins leave on a screen `width` px wide. */
  const roomOn = (width: number) => width - 2 * ((width * 24) / DESIGN_W)

  /** The px the browser computes from the share `belowBoard` writes. */
  const resolved = (css: string, height: number): number =>
    Math.max(
      ...(css.match(/calc\([^)]*\)/g) ?? []).map((term) => {
        const [, design, px] = term.match(/100% \/ \d+ \* ([\d.]+)(?: \+ ([\d.]+)px)?/) ?? []
        return (height * Number(design)) / DESIGN_H + Number(px ?? 0)
      }),
    )

  /** The rows on a `width`×`height` screen, and where each of them ends. */
  const rowsOn = (width: number, height: number) => {
    const rows = stackedRows({ room: roomOn(width), height }, GRID)
    return {
      ...rows,
      pairTop: resolved(rows.pair.top, height),
      boardBottom: (height * GRID.top) / DESIGN_H + rows.board.card * CARD_RATIO,
      pairBottom: resolved(rows.pair.top, height) + rows.pair.card * CARD_RATIO,
    }
  }

  const PHONES = [
    [320, 480],
    [360, 640],
    [375, 667],
    [390, 844],
    [428, 926],
    [844, 390],
  ]

  it('draws the frame it was drawn on as it was drawn', () => {
    const rows = rowsOn(390, 844)
    expect(rows.board.card).toBe(62)
    expect(rows.board.offset).toBe(0)
    expect(rows.pair.card).toBe(148)
    expect(rows.pairTop).toBe(400)
  })

  it('keeps the drawing where the screen has room for it', () => {
    // A 375×667 phone: the board's 59.4 cards end at 327.3, under the pair's
    // drawn 400 — and the pair keeps its 148 there.
    const rows = rowsOn(375, 667)
    expect(rows.board.card).toBeCloseTo(59.37, 2)
    expect(rows.pairTop).toBeCloseTo(331.32, 1)
    expect(rows.pair.card).toBe(148)
    expect(rows.pairBottom).toBeCloseTo(544.44, 1)
  })

  it('puts both rows on a phone lying sideways', () => {
    // 844×390: the width's 141.6 cards would be 203.9 tall, and the pair drawn
    // under them would end 172 past the screen. The board comes down to what is
    // left above the pair, and the pair takes the width the rest of the screen
    // has: 184.8 to 390, which is 142.5 across.
    const rows = rowsOn(844, 390)
    expect(rows.board.card).toBeCloseTo(21.86, 1)
    expect(rows.pairTop).toBeCloseTo(184.83, 1)
    expect(rows.pair.card).toBeCloseTo(142.48, 1)
    expect(rows.pairBottom).toBeCloseTo(390, 1)
  })

  it('centres the board when the height takes its width', () => {
    // A card sized by the room the margins give is the whole room; one that has
    // come down is narrower, and it is placed in the middle of it.
    expect(rowsOn(390, 844).board.offset).toBe(0)
    expect(rowsOn(844, 390).board.offset).toBeGreaterThan(0)
  })

  it('never puts the pair over the board, and never off the screen', () => {
    for (const [width, height] of PHONES) {
      const rows = rowsOn(width, height)
      expect(rows.board.card).toBeGreaterThan(0)
      expect(rows.pairTop).toBeGreaterThanOrEqual(rows.boardBottom)
      expect(rows.pairBottom).toBeLessThanOrEqual(height + 0.001)
    }
  })
})
