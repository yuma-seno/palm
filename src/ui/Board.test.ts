import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseCards } from '../../game/testing'
import { Board, rowOf } from './Board'
import { DESIGN_W } from './design'

const LIFT = 'translateY(calc(var(--u) * -8))'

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

