import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseCards } from '../../game/testing'
import { CARD_RATIO } from '../dealerBoard'
import { Board, belowBoard, rowOf } from './Board'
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
 * The board's top is a share of the screen while its cards are sized from the
 * band's own measure, so the row ends at a share plus a px — and the pair under
 * it was drawn at a share. On a screen shorter than the design's 844 the two
 * meet, which is the pair sitting over the board.
 */
describe('the row under the board', () => {
  /** The px a `top` drawn by `belowBoard` comes to on a screen `height` tall. */
  const resolve = (css: string, height: number): number =>
    Math.max(
      ...(css.match(/calc\([^)]*\)/g) ?? []).map((term) => {
        const [, design, px] = term.match(/100% \/ \d+ \* ([\d.]+)(?: \+ ([\d.]+)px)?/) ?? []
        return (height * Number(design)) / DESIGN_H + Number(px ?? 0)
      }),
    )

  /** Where the pair starts on a viewport, with the row measured as the screen measures it. */
  const pairTop = (width: number, height: number): number => {
    const margin = (width * 24) / DESIGN_W
    const { card } = rowOf(width - margin * 2, 8)
    return resolve(belowBoard(400, 306, card), height)
  }

  /** The bottom of the board's cards on the same viewport. */
  const boardBottom = (width: number, height: number): number => {
    const margin = (width * 24) / DESIGN_W
    const { card } = rowOf(width - margin * 2, 8)
    return (height * 306) / DESIGN_H + card * CARD_RATIO
  }

  it('stands where the drawing puts it on the phone it was drawn for', () => {
    // A 390×844 phone: 62 cards ending at 395.3, and the pair drawn at 400.
    expect(pairTop(390, 844)).toBe(400)
  })

  it('starts under the board on a phone the drawn 400 sits over', () => {
    // 375×667: 59.4 cards ending at 327.3, under a pair drawn at 316.
    expect(pairTop(375, 667)).toBeCloseTo(331.32, 1)
    // 320×480: 49.7 cards ending at 245.6, under a pair drawn at 227.5.
    expect(pairTop(320, 480)).toBeCloseTo(249.63, 1)
    // 844×390: 141.6 cards ending at 345.3, under a pair drawn at 184.8.
    expect(pairTop(844, 390)).toBeCloseTo(349.34, 1)
  })

  it('never leaves the pair over the board', () => {
    for (const [width, height] of [
      [320, 480],
      [360, 640],
      [375, 667],
      [390, 844],
      [428, 926],
      [844, 390],
    ]) {
      expect(pairTop(width, height)).toBeGreaterThanOrEqual(boardBottom(width, height))
    }
  })
})
