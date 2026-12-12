import { describe, expect, it } from 'vitest'
import {
  bestFive,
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
  usedOnBoard,
} from './hand'
import { parseCards } from './testing'

const value = (text: string) => evaluate(parseCards(text))
const five = (text: string) => bestFive(parseCards(text))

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

describe('bestFive', () => {
  it('names the five cards of the hand, not the first five dealt', () => {
    // The ace-high flush: the two hearts held and three of the board's.
    expect(five('Ah Kh Qh 9h 2c 3d 4h')).toEqual([0, 1, 2, 3, 6])
  })

  it('leaves out a card that would only make a smaller hand of the same kind', () => {
    // Six hearts: the best five are the top five, so the 3 is not one of them.
    expect(five('Ah Kh Qh 9h 4h 3h 2c')).toEqual([0, 1, 2, 3, 4])
  })

  it('takes the board alone when the cards held do not improve it', () => {
    // A royal flush out: the two held make nothing better and take no part.
    expect(five('2c 3d As Ks Qs Js Ts')).toEqual([2, 3, 4, 5, 6])
  })

  it('refuses fewer than five cards, the same as evaluate', () => {
    expect(() => five('Ah Kh')).toThrow('a hand needs at least five cards')
  })
})

describe('usedOnBoard', () => {
  it('names the board cards of the hand the two cards held made', () => {
    // A♠ K♠ held, Q♠ J♠ 2♥ 9♠ 3♦ out: the flush is A K Q J 9, so the heart and
    // the 3 are not part of it.
    expect(usedOnBoard(parseCards('As Ks'), parseCards('Qs Js 2h 9s 3d'))).toEqual([0, 1, 3])
  })

  it('uses the whole board when the board is the hand', () => {
    expect(usedOnBoard(parseCards('2c 3d'), parseCards('As Ks Qs Js Ts'))).toEqual([0, 1, 2, 3, 4])
  })

  it('uses every card out when five are all there is', () => {
    expect(usedOnBoard(parseCards('As Ks'), parseCards('Qs Js 2h'))).toEqual([0, 1, 2])
  })

  it('uses nothing before there is a board to read', () => {
    expect(usedOnBoard(parseCards('As Ks'), [])).toEqual([])
    expect(usedOnBoard(parseCards('As Ks'), parseCards('Qs Js'))).toEqual([])
    expect(usedOnBoard(parseCards('As'), parseCards('Qs Js 2h'))).toEqual([])
  })
})
