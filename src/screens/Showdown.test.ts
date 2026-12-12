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
