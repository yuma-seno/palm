import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CardMark } from './Card'

/**
 * The mark, measured against the icon it comes from (designs/111): the card's
 * box is 12..80 × 10..100 and the spade's own box is 17..83 × 8..96. The spade
 * was placed by eye once and sat below and right of the card's middle for as
 * long as nobody measured it, so this measures it.
 */
const CARD = { x: [12, 80], y: [10, 100] }
const SPADE = { x: [17, 83], y: [8, 96] }

const markup = renderToStaticMarkup(createElement(CardMark, { size: 100 }))

describe('the mark', () => {
  it('puts the spade at the centre of the card', () => {
    const transform = /<g transform="translate\((-?[\d.]+) (-?[\d.]+)\) scale\(([\d.]+)\)">/.exec(markup)
    expect(transform).not.toBeNull()
    const [tx, ty, scale] = transform!.slice(1).map(Number)
    const middle = (box: number[]) => (box[0] + box[1]) / 2
    expect(tx + middle(SPADE.x) * scale).toBeCloseTo(middle(CARD.x), 2)
    expect(ty + middle(SPADE.y) * scale).toBeCloseTo(middle(CARD.y), 2)
  })

  it('turns the corner up in the accent colour', () => {
    expect(markup).toContain('fill="var(--acc)"')
  })
})
