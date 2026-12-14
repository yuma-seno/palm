import i18next from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SeatSelect } from './SeatSelect'
import type { TableState } from '../game'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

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
  handCategory: null,
  wentToShowdown: false,
  delta: 0,
  won: 0,
  away: false,
  waitingForBigBlind: false,
  canAway: true,
  busted: false,
  moveTo: null,
  nextDeal: null,
  showdown: null,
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
    expect(html).toContain(`aria-label="${i18next.t('invite.qrLabel', { code: '7QF2' })}"`)
  })

  it('still sits the device down, and says which seat that is', () => {
    expect(html).toContain(i18next.t('seats.sit', { seat: 3 }))
  })

  it('heads the screen with the design’s own title, from the left', () => {
    // designs/249 v4: the caption the middle of the screen carried is the title
    // now, and it is left on the room's own margin.
    expect(html).toContain(ja.seats.choose)
    expect(html).toContain('font-size:min(28px, calc(var(--u) * 28));font-weight:300')
  })

  it('puts the ring between the title and the way in, with the margins equal', () => {
    // The design's rule for the screen: whatever the state does to the height of
    // the picture, the air above it and the air below it are the same. The foot
    // of the column is the way out's own row — a thumb's box above the home
    // indicator — which is the design's 138 on the design's frame and the row
    // itself on one squarer than that, where a share of the height would put the
    // ring on top of the way out (issue #251).
    const at = html.indexOf('top:calc(100% / 844 * 136)')
    const column = html.lastIndexOf('<div', at)
    const opened = html.slice(column, html.indexOf('>', at))
    expect(opened).toContain('bottom:max(calc(100% / 844 * 138), calc(var(--safe-bottom) + calc(var(--u) * 106)))')
    expect(opened).toContain('justify-content:center')
    // …and the ring of seats is drawn inside it, not on a place of its own.
    expect(html.slice(at, html.indexOf('</div></div>', at))).toContain('role="group"')
  })

  it('keeps the way in clear of the way out, on any frame', () => {
    // 04a's one button is the design's 706, and on a frame squarer than the
    // design's that place is inside the way out's row: the button is lifted to
    // the room above it rather than drawn over the leave button under it (#251).
    expect(html).toContain('top:min(calc(100% / 844 * 706), calc(100% - calc(var(--safe-bottom) + calc(var(--u) * 106))))')
  })

  it('keeps the line the button answers with above the button', () => {
    // A seat taken while the ring was open puts its answer under the ring
    // (`seat_taken` in useRoom.ts). The button is lifted on a squarer frame, so
    // the line is lifted first: drawn at the design's 650 it would be behind the
    // button's own face rather than under the ring (#251).
    const withError = renderToStaticMarkup(
      createElement(SeatSelect, {
        state: choosing,
        preferred: 2,
        error: ja.error.seatTaken,
        onSit: () => undefined,
        onLeave: () => undefined,
      }),
    )
    expect(withError).toContain(ja.error.seatTaken)
    expect(withError).toContain('top:min(calc(100% / 844 * 650), calc(100% - calc(var(--safe-bottom) + calc(var(--u) * 130))))')
  })

  it('draws the blinds on the room’s own line, with nothing holding a column open', () => {
    // The empty 40 the blinds row carried pushed the row off the middle of the
    // screen to make room for a column that was not there (issue #249).
    expect(html).toContain(`2/5${i18next.t('common.ante', { amount: 5 })}`)
    expect(html).not.toContain('width:calc(var(--u) * 40)')
    expect(html).toContain('justify-content:space-between')
  })
})
