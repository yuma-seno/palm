import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SeatWait } from './SeatWait'
import type { TableState } from '../game'

/**
 * 04 — the seat that is waiting for the first hand (designs/111, palm-wait, and
 * designs/134 for the seat that changed): the ring is now the way to another
 * seat, and a seat that came back waits for the big blind.
 */
const waiting: TableState = {
  roomId: '7QF2',
  phase: 'waiting',
  seat: 2,
  seats: 10,
  taken: [false, false, true, false, false, false, false, false, false, false],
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
  delta: 0,
  away: false,
  waitingForBigBlind: false,
  canAway: true,
  moveTo: null,
}

const html = (state: TableState) =>
  renderToStaticMarkup(
    createElement(SeatWait, {
      state,
      onMove: () => undefined,
      onDealerMove: () => undefined,
      onLeave: () => undefined,
    }),
  )

function seatTag(markup: string, seat: number): string {
  const at = markup.indexOf(`aria-label="${seat}番"`)
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1)
}

describe('waiting for the deal', () => {
  it('makes an empty seat a way to move, not a way to sit down', () => {
    const markup = html(waiting)
    // An empty seat is pressable; the seat this device holds is drawn as the
    // paper it is sitting on, and stays unpressed — the room refuses a move to
    // the seat you are in, so offering it here would ask for nothing.
    expect(seatTag(markup, 4)).not.toContain('disabled')
    expect(seatTag(markup, 5)).not.toContain('disabled')
    expect(seatTag(markup, 3)).toContain('background:var(--fg)')
    expect(seatTag(markup, 3)).toContain('disabled')
  })

  it('rings the seat a waiting move asked for', () => {
    expect(seatTag(html({ ...waiting, moveTo: 4 }), 5)).toContain('border:2px solid var(--acc)')
  })

  it('says when a seat that came back will be dealt again', () => {
    // The big blind has not come round yet: the ring includes the seat, but
    // nothing is dealt to it.
    expect(html({ ...waiting, waitingForBigBlind: true })).toContain('BBが回ると配られます')
    expect(html(waiting)).not.toContain('BBが回ると配られます')
  })
})
