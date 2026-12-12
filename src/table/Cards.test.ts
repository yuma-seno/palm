import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CARD_OVERLAP, CardRow } from './Cards'
import type { Card } from '../game'

const cards: Card[] = [
  { rank: 14, suit: 's' },
  { rank: 13, suit: 's' },
]

const markup = (width: number) =>
  renderToStaticMarkup(createElement(CardRow, { cards, width }))

describe('the pair on the showdown', () => {
  it('keeps the left card over the right, so its corner is not covered', () => {
    // designs/111, rule 18: the rank and the pip are read in the bottom-right
    // corner, which is the edge the card beside them covers. The hand on the
    // table is drawn the same way.
    const showdown = markup(148)
    expect(showdown).toContain('z-index:2')
    expect(showdown).toContain('z-index:1')
    expect(showdown.indexOf('z-index:2')).toBeLessThan(showdown.indexOf('z-index:1'))
  })

  it('covers the design’s 33 of the card beside it, so the pair is one picture', () => {
    // Turning the pair around is the whole change: a wider pair would be a
    // different row rather than the design's.
    const showdown = markup(148)
    expect(showdown).toContain(`left:${148 - CARD_OVERLAP}px`)
    expect(showdown).toContain(`width:${148 + 148 - CARD_OVERLAP}px`)
  })
})
