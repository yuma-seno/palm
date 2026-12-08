import { describe, expect, it } from 'vitest'
import {
  compare,
  evaluate,
  FLUSH,
  FULL_HOUSE,
  HIGH_CARD,
  PAIR,
  QUADS,
  STRAIGHT,
  STRAIGHT_FLUSH,
  TRIPS,
  TWO_PAIR,
} from './hand'
import { parseCards } from './testing'

const value = (text: string) => evaluate(parseCards(text))

describe('evaluate', () => {
  it('names every category from seven cards', () => {
    expect(value('9h 8h 7h 6h 5h 2c 3d')).toEqual({ category: STRAIGHT_FLUSH, ranks: [9] })
    expect(value('9h 9d 9c 9s 5h 2c 3d')).toEqual({ category: QUADS, ranks: [9, 5] })
    expect(value('9h 9d 9c 5s 5h 2c 3d')).toEqual({ category: FULL_HOUSE, ranks: [9, 5] })
    expect(value('Kh Qh 8h 5h 2h 3c 4d')).toEqual({
      category: FLUSH,
      ranks: [13, 12, 8, 5, 2],
    })
    expect(value('9h 8d 7c 6s 5h Kh 2c')).toEqual({ category: STRAIGHT, ranks: [9] })
    expect(value('9h 9d 9c Ks 5h 2c 3d')).toEqual({ category: TRIPS, ranks: [9, 13, 5] })
    expect(value('9h 9d 5c 5s Kh 2c 3d')).toEqual({ category: TWO_PAIR, ranks: [9, 5, 13] })
    expect(value('9h 9d Kc 5s 8h 2c 3d')).toEqual({ category: PAIR, ranks: [9, 13, 8, 5] })
    expect(value('9h 7d Kc 5s 8h 2c 3d')).toEqual({
      category: HIGH_CARD,
      ranks: [13, 9, 8, 7, 5],
    })
  })

  it('counts the ace low in A-2-3-4-5 and not otherwise', () => {
    expect(value('Ah 2d 3c 4s 5h Kh Qc')).toEqual({ category: STRAIGHT, ranks: [5] })
    expect(value('Ah Kd Qc Js Th 2c 3d')).toEqual({ category: STRAIGHT, ranks: [14] })
    expect(compare(value('6h 5d 4c 3s 2h Kc Qd'), value('Ah 2d 3c 4s 5h Kc Qd'))).toBeGreaterThan(0)
    expect(compare(value('Ah 2d 3c 4s 5h Kc Qd'), value('As 2h 3d 4c 5s Kd Qh'))).toBe(0)
  })

  it('takes the best five of seven, not the first five', () => {
    // Aces full of nines beats nines full of aces.
    expect(value('Ah Ad Ac 9d 9h 9c 2c')).toEqual({ category: FULL_HOUSE, ranks: [14, 9] })
    expect(value('Ah Ad 9c 9d 9h Kc Kh')).toEqual({ category: FULL_HOUSE, ranks: [9, 14] })
    expect(value('2c 2d 2h 2s 9d Kc 3h')).toEqual({ category: QUADS, ranks: [2, 13] })
    // Six hearts: the best five of the flush are its top five.
    expect(value('Ah Jh 8h 5h 2h 9h 3c')).toEqual({
      category: FLUSH,
      ranks: [14, 11, 9, 8, 5],
    })
  })

  it('compares hands by category first, then by kicker', () => {
    expect(compare(value('Ah Ad 7c 5s 2h'), value('Kh Kd Ac Qs 2h'))).toBeGreaterThan(0)
    expect(compare(value('Ah Kd Qc Js 9h'), value('As Kh Qd Jc 8h'))).toBeGreaterThan(0)
    expect(compare(value('Ah Ad 7c 5s 2h'), value('Ah Ad 7c 5s 2c'))).toBe(0)
    expect(compare(value('9h 8h 7h 6h 5h'), value('Ah Ad Ac As 2h'))).toBeGreaterThan(0)
  })
})
