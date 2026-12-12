import { describe, expect, it } from 'vitest'
import { parseCards } from '../game/testing'
import { boardBox, usedOnBoard } from './dealerBoard'

describe('boardBox', () => {
  it('turns the board on the spot for a phone held upright', () => {
    expect(boardBox(390, 844)).toEqual({ turned: true, width: 844, height: 390 })
  })

  it('leaves a phone already held sideways as it is', () => {
    expect(boardBox(844, 390)).toEqual({ turned: false, width: 844, height: 390 })
  })

  it('gives a square screen a board of the design’s own shape, not a square one', () => {
    // 500 across holds 500 / 2.164 of the board's 390 side; the felt above and
    // below is what keeps a card's width and its height the same design px.
    expect(boardBox(500, 500)).toEqual({ turned: false, width: 500, height: 500 * (390 / 844) })
  })

  it('keeps the design’s shape in a box squarer than it, so a card and its slot agree', () => {
    // A 331-wide frame — a landscape glass less its notch — would otherwise give
    // the board 844 x 331: the slots 152 apart and the cards 118.8 wide, with the
    // cards standing into the pill under them.
    const box = boardBox(331, 844)
    expect(box.width / box.height).toBeCloseTo(844 / 390)
    expect(box.width).toBeCloseTo(331 * (844 / 390))
    expect(box.height).toBeCloseTo(331)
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
