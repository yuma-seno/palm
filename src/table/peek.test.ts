import { describe, expect, it } from 'vitest'
import { handAt, ODDS } from './peek'

describe('the hand at rest', () => {
  it('is the design’s pair, centred on the screen', () => {
    // designs/111, palm-table: two 150s with 44 covered, from 67 to 323.
    expect(handAt(false)).toEqual({ card: 150, step: 106, total: 256, left: 67, top: 600 })
  })
})

describe('the hand lifted beside the odds', () => {
  it('takes whatever the odds card leaves, and no more', () => {
    // Rule 18: 確率のカードは幅 152 まで、手札は残りいっぱい. The card is 152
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
