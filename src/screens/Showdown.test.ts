import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Showdown } from './Showdown'
import type { TableState } from '../game'

/**
 * The showdown a hand ended on, for one seat: the state the room sends, with
 * nothing in it a player would not be sent.
 */
const ended: TableState = {
  roomId: '7QF2',
  phase: 'showdown',
  seat: 3,
  seats: 10,
  taken: [false, false, true, false, false, false, false, false, false, false],
  hasDealer: true,
  dealer: null,
  holeCards: [
    { rank: 14, suit: 's' },
    { rank: 13, suit: 's' },
  ],
  community: [],
  stack: 1875,
  bet: 0,
  pot: 0,
  currentBet: 0,
  isTurn: false,
  toAct: null,
  callAmount: 0,
  minBet: 50,
  smallBlind: 2,
  bigBlind: 5,
  ante: 5,
  post: 'button',
  actionResult: null,
  handName: 'フラッシュ',
  delta: 375,
  away: false,
  waitingForBigBlind: false,
  canAway: true,
  moveTo: null,
}

const render = (state: TableState) =>
  renderToStaticMarkup(
    createElement(Showdown, {
      state,
      onDealerMove: () => undefined,
      onLeave: () => undefined,
      onAway: () => undefined,
    }),
  )

describe('the showdown of a seat that is away', () => {
  it('offers the way back', () => {
    expect(render({ ...ended, away: true })).toContain('復席')
  })

  it('offers nothing to a seat that is at the table', () => {
    // The way in is the table's: this screen only undoes an away.
    expect(render(ended)).not.toContain('復席')
  })
})

/**
 * The same hand read on a board: A♠ K♠ in the seat, Q♠ J♠ 2♥ 9♠ 3♦ out. The
 * flush is A K Q J 9, so three of the five board cards made it and the heart and
 * the 3 did not.
 */
const read: TableState = {
  ...ended,
  holeCards: [
    { rank: 14, suit: 's' },
    { rank: 13, suit: 's' },
  ],
  community: [
    { rank: 12, suit: 's' },
    { rank: 11, suit: 's' },
    { rank: 2, suit: 'h' },
    { rank: 9, suit: 's' },
    { rank: 3, suit: 'd' },
  ],
}

const LIFT = 'translateY(-8px)'

/** How many board cards the screen draws standing out of the row. */
const lifted = (markup: string) => markup.split(LIFT).length - 1

describe('the showdown board', () => {
  it('stands out the board cards the hand was made of', () => {
    expect(lifted(render(read))).toBe(3)
  })

  it('points at nothing when the pot was won without a hand being read', () => {
    expect(lifted(render({ ...read, handName: null }))).toBe(0)
  })
})
