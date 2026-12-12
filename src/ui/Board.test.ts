import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseCards } from '../../game/testing'
import { Board } from './Board'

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
