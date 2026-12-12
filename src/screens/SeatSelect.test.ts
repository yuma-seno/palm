import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SeatSelect } from './SeatSelect'
import type { TableState } from '../game'

/** 04a — the ring before anybody sits down, with this device's seat remembered. */
const choosing: TableState = {
  roomId: '7QF2',
  phase: 'waiting',
  seat: null,
  hand: 0,
  seats: 10,
  taken: [false, true, false, false, false, false, false, false, true, false],
  hasDealer: false,
  dealer: null,
  holeCards: [],
  community: [],
  stack: 1000,
  bet: 0,
  pot: 0,
  currentBet: 0,
  isTurn: false,
  toAct: null,
  callAmount: 0,
  minBet: 5,
  smallBlind: 2,
  bigBlind: 5,
  ante: 5,
  post: null,
  actionResult: null,
  handName: null,
  wentToShowdown: false,
  delta: 0,
  away: false,
  waitingForBigBlind: false,
  canAway: true,
  busted: false,
  moveTo: null,
  nextDeal: null,
}

const html = renderToStaticMarkup(
  createElement(SeatSelect, {
    state: choosing,
    preferred: 2,
    error: null,
    onSit: () => undefined,
    onLeave: () => undefined,
  }),
)

/**
 * 04a is the same room as the wait, one step earlier, so the code at the top of
 * it is the same way to let a friend in (designs/144 v3 keeps both screens
 * pressable: the earlier version had taken this one out).
 */
describe('choosing a seat', () => {
  it('opens the room’s own QR from the code at the top', () => {
    expect(html).toContain('aria-label="卓のコード 7QF2 の QR を出す"')
  })

  it('still sits the device down, and says which seat that is', () => {
    expect(html).toContain('3番に座る')
  })
})
