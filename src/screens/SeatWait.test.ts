import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SeatWait } from './SeatWait'
import type { TableState } from '../game'

const seated: TableState = {
  roomId: '7QF2',
  phase: 'waiting',
  seat: 3,
  seats: 10,
  taken: [false, false, true, true, false, false, false, false, false, false],
  hasDealer: true,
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
  minBet: 0,
  smallBlind: 2,
  bigBlind: 5,
  ante: 5,
  post: null,
  actionResult: null,
  handName: null,
  delta: 0,
  away: false,
}

const html = (state: TableState) =>
  renderToStaticMarkup(
    createElement(SeatWait, { state, onDealerMove: () => undefined, onLeave: () => undefined }),
  )

describe('the wait for the first hand', () => {
  it('says when the room starts itself, and it is not when every seat is filled', () => {
    // designs/142 §4: a dealerless room has nobody to wait on, so naming one
    // would be a promise the room does not keep. The promise it does keep is the
    // engine's own — two seats with someone in them — and this room has ten, so a
    // line that waited for all ten would never come true.
    const markup = html({ ...seated, hasDealer: false })
    expect(markup).toContain('2 人そろうと自動ではじまります')
    expect(markup).not.toContain('全員そろうと')
    expect(markup).not.toContain('ディーラーがはじめるのを待っています')
  })

  it('still waits for the person who holds the dealer', () => {
    expect(html(seated)).toContain('ディーラーがはじめるのを待っています')
  })

  it('offers the deal to the seat that holds the room’s account', () => {
    expect(html({ ...seated, dealer: { canDeal: true, canReveal: false } })).toContain('あなたが配ります')
  })
})
