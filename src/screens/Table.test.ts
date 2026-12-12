import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Table } from './Table'
import type { TableState } from '../game'

/**
 * The table a hand starts on, for one seat: the state the room sends once the
 * ante and the blinds have been posted and two cards dealt (issue #123).
 */
const dealt: TableState = {
  roomId: '7QF2',
  phase: 'preflop',
  seat: 3,
  seats: 10,
  taken: [false, false, false, true, false, false, false, false, false, false],
  hasDealer: false,
  dealer: null,
  holeCards: [
    { rank: 14, suit: 'h' },
    { rank: 13, suit: 's' },
  ],
  community: [],
  stack: 1000,
  // The big blind's own bet: the ante it paid first is in the pot, not here.
  bet: 5,
  pot: 12,
  currentBet: 5,
  isTurn: false,
  toAct: 5,
  callAmount: 0,
  minBet: 10,
  smallBlind: 2,
  bigBlind: 5,
  ante: 5,
  post: 'big',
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
    createElement(Table, {
      state,
      onAction: () => undefined,
      onAway: () => undefined,
      onDealerMove: () => undefined,
    }),
  )

const times = (markup: string, needle: string) => markup.split(needle).length - 1

describe('the hand being dealt on the table', () => {
  it('shows the blind this seat posted, with the ante kept out of it', () => {
    // palm-motion, strip A: アンティ 5 は BB の数字に足さずポットへ. The number
    // beside the badge is the bet, so the big blind reads 5 and not 10.
    const markup = html(dealt)
    expect(markup).toContain('>BB 5<')
    expect(markup).toContain('>5<')
    expect(markup).not.toContain('>10<')
  })

  it('brings the blind forward, and the big blind lands after the small one', () => {
    // Both the badge and the number it sits beside travel, 80ms each.
    expect(times(html(dealt), 'animation-name:blind')).toBe(2)
    expect(times(html(dealt), 'animation-delay:80ms')).toBe(2)
    expect(times(html({ ...dealt, post: 'small', bet: 2 }), 'animation-name:blind')).toBe(2)
    expect(times(html({ ...dealt, post: 'small', bet: 2 }), 'animation-delay:0ms')).toBe(2)
    // The button is a marker, not chips: it is simply on its seat.
    expect(times(html({ ...dealt, post: 'button' }), 'animation-name:blind')).toBe(0)
  })

  it('deals both cards from the middle of the table, one after the other', () => {
    // 120ms a card, the second leaving 60ms after the first, and the pair
    // waiting for the blinds' 240ms beat to finish before either moves.
    const markup = html(dealt)
    expect(times(markup, 'animation-name:deal')).toBe(2)
    expect(times(markup, 'animation-duration:120ms')).toBe(2)
    expect(times(markup, '--deal-from:calc(100dvh / 844 * -290)')).toBe(2)
    expect(times(markup, 'animation-delay:240ms')).toBe(1)
    expect(times(markup, 'animation-delay:300ms')).toBe(1)
  })

  it('turns a face over about the card’s top edge', () => {
    // The card is face down on the first paint, and the face is waiting edge-on
    // for the back to fold away (palm-motion, strip C).
    const markup = html(dealt)
    expect(times(markup, 'transform-origin:top')).toBe(4)
    expect(times(markup, 'transform:rotateX(90deg)')).toBe(2)
    // With no thumb on it the turn is a back-to-face one, so it is the back that
    // waits its half: 80ms to fold the face away, then 80ms for the back.
    expect(times(markup, 'transition:transform 80ms var(--ease-out) 0ms')).toBe(2)
    expect(times(markup, 'transition:transform 80ms var(--ease-out) 80ms')).toBe(2)
  })
})
