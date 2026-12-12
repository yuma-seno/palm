import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseCards } from '../../game/testing'
import { Board, cardWidth } from './Board'

const LIFT = 'translateY(-8px)'

/** A board drawn on a 390px phone, with the measure readable in the markup. */
const board = (cards: string, used: number[] = []) =>
  renderToStaticMarkup(
    createElement(Board, {
      cards: parseCards(cards),
      used,
      width: 62,
      gap: 8,
      left: 24,
      top: 'top',
      unit: (px: number) => `x${px}`,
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

describe('the width a card takes in the row', () => {
  it('divides the room between the margins five ways, less the air between them', () => {
    // designs/142 §1: the row is measured, not fixed. A 390 phone leaves 342
    // between the 24 margins and gives each of the five 62 (342 = 5×62 + 4×8).
    expect(cardWidth(342, 8)).toBe(62)
  })

  it('gives a narrower phone narrower cards rather than a row that runs off it', () => {
    // A 360 phone leaves 315.7 between the same two margins. The five fill it
    // exactly; at a fixed 62 the row would end four px past the right edge.
    const margin = (360 * 24) / 390
    const room = 360 - margin * 2
    const card = cardWidth(room, 8)
    expect(card).toBeCloseTo(56.74, 2)
    expect(card * 5 + 8 * 4).toBeCloseTo(room, 6)
    expect(margin + 62 * 5 + 8 * 4).toBeGreaterThan(360)
  })
})
