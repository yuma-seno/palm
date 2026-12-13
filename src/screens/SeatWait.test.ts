import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { SeatWait } from './SeatWait'
import { FrameContext } from '../ui/Stage'
import { appFrame, frameUnit } from '../ui/frame'
import type { Frame } from '../ui/frame'
import type { TableState } from '../game'

/**
 * 04 — the seat that is waiting for the first hand (designs/111, palm-wait, and
 * designs/134 for the seat that changed): the ring is now the way to another
 * seat, and a seat that came back waits for the big blind. A dealerless room
 * (designs/142 §4) has no dealer to start it, so its first hand is a seat's.
 */
const waiting: TableState = {
  roomId: '7QF2',
  phase: 'waiting',
  seat: 2,
  hand: 0,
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
  wentToShowdown: false,
  delta: 0,
  away: false,
  waitingForBigBlind: false,
  canAway: true,
  busted: false,
  moveTo: null,
  nextDeal: null,
}

const html = (state: TableState, sheet = false, frame?: Frame) =>
  renderToStaticMarkup(
    createElement(
      FrameContext.Provider,
      { value: frame ?? appFrame(390, 844) },
      createElement(SeatWait, {
        state,
        onMove: () => undefined,
        onDealerMove: () => undefined,
        onLeave: () => undefined,
        onClose: () => undefined,
        onAway: () => undefined,
        onRevive: () => undefined,
        sheet,
      }),
    ),
  )

// The invite card is a room's address, and a markup render has no browser to take
// the origin from. The drag that closes the sheet it opens arrives as its own
// module and listens on the window until it has — after the last test here — so
// the stand-in stays for the file and takes the listeners nothing fires on.
beforeAll(() => {
  vi.stubGlobal('window', {
    location: { origin: 'https://palm.test' },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })
})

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

  it('offers the first deal to a seat, rather than starting the room itself', () => {
    // designs/142 §4: a dealerless room has nobody to wait on, so naming one
    // would be a promise the room does not keep. It does not start itself
    // either — the table's first hand is a seat's — so the offer is the same one
    // the dealer's phone gets, on a room that has no dealer at all.
    expect(html(waiting)).not.toContain('配る')
    expect(html(waiting)).not.toContain('自動で')
    expect(html(waiting)).toContain('2 人からはじめられます')
    expect(html(waiting)).not.toContain('ディーラーがはじめるのを待っています')

    // Two seats with someone in them is what makes it dealable — the engine's
    // own count (`canDeal`), and not every one of the ten this room has.
    const offered = html({ ...waiting, dealer: { canDeal: true, canReveal: false } })
    expect(offered).toContain('あなたが配ります')
    expect(offered).toContain('配る')
    expect(offered).not.toContain('全員そろうと')
  })

  it('still waits for the person who holds the dealer', () => {
    expect(html({ ...waiting, hasDealer: true })).toContain('ディーラーがはじめるのを待っています')
  })

  it('offers the deal to the seat that holds the room’s account', () => {
    expect(html({ ...waiting, hasDealer: true, dealer: { canDeal: true, canReveal: false } })).toContain(
      'あなたが配ります',
    )
  })

  it('shows the room’s code and QR to the next person who joins', () => {
    // designs/144 and the dealer's board while the seats fill: a room with no
    // board has nowhere else to draw the pair, so the wait does — the code to
    // read out, and the plate a camera takes at arm's length.
    const markup = html(waiting)
    expect(markup).toContain('aria-label="卓のコード 7QF2 の QR を出す"')
    expect(markup).toContain('卓のコード')
    expect(markup).toContain('7QF2')
    expect(markup).toContain('QR か 4 文字のコードで入る')
    expect(markup).toContain('width:112px;height:112px')
  })

  it('opens the full sheet from the card, and nothing until it is pressed', () => {
    // The sheet is the bigger QR, the address, and the two ways to pass it on.
    expect(html(waiting)).not.toContain('友達を呼ぶ')
    expect(html(waiting, true)).toContain('友達を呼ぶ')
  })

  it('leaves the count to the ring, and gives the ring its name', () => {
    // The ring draws every seat the room sent as taken, so a line under it
    // counting the same seats said the same thing twice (issue #231). What a
    // face says to the eye has to be said to a reader too: a seat is named by
    // its number and a taken seat only by `disabled`, so the count is the ring's
    // own name.
    const markup = html(waiting)
    expect(markup).toContain('role="group"')
    expect(markup).toContain('aria-label="1人が着席"')
    expect(markup).not.toMatch(/>1人が着席</)
    expect(html({ ...waiting, taken: [true, true, true, ...waiting.taken.slice(3)] })).toContain(
      'aria-label="3人が着席"',
    )
  })

  it('brings a seat that stepped away back, on the one screen the room draws', () => {
    // A room that fell back to the wait because too few players are left draws no
    // table and no showdown, and both of those are where 復席 lives. Without it
    // here the seat could not be dealt to again, so the line under the ring is the
    // press that brings it back.
    expect(html(waiting)).not.toContain('復席')
    const away = html({ ...waiting, away: true })
    expect(away).toContain('復席')
    // The seat's own condition, rather than the room's: what it has to do first.
    expect(away).not.toContain('人からはじめられます')
  })

  it('asks a cleaned-out seat the question the fallback would otherwise bury', () => {
    // The hand that took this seat's chips is the one that took the room down to
    // one player to deal to, so the room is on the wait — and neither the table
    // nor the showdown, which ask this question, is drawn on it. A seat with
    // nothing to buy back is not asked, and the room's own code stays above it.
    expect(html(waiting)).not.toContain('リバイする')
    const busted = html({ ...waiting, stack: 0, busted: true })
    expect(busted).toContain('チップが無くなりました')
    expect(busted).toContain('リバイする')
    expect(busted).toContain('抜ける')
    expect(busted).toContain('卓のコード 7QF2')
  })

  it('offers to disband the room beside the way out of the seat', () => {
    // A room with no dealer screen has no other place to end the table from, and
    // the room takes the ask from a seat while it is waiting for people.
    const markup = html(waiting)
    expect(markup).toContain('お開きにする')
    expect(markup).toContain('退出する')
  })
})

/**
 * The invite is the screen's reason to be looked at, and it is a plate with a
 * code's ink on it: both are design px of the frame like the code beside them, so
 * a camera reads the same band round the ink at any size. A plate left in glass px
 * grows against its neighbours on a frame smaller than the design — at 320 x 568
 * it would take 43% of the frame where the design puts it at 29%.
 */
describe('the plate the invite’s QR is drawn on', () => {
  /** 88 of ink and 12 a side of margin, from `RoomInvite`. */
  const INK = 88
  const CARD = INK + 12 * 2

  it('is the design’s band at the design’s own frame', () => {
    const markup = html(waiting)
    expect(markup).toContain(`width:${CARD}px;height:${CARD}px`)
    expect(markup).toContain(`gap:calc(var(--u) * 20)`)
  })

  it('shrinks with the frame, ink and margin together', () => {
    const unit = frameUnit(appFrame(320, 568))
    const markup = html(waiting, false, appFrame(320, 568))
    expect(markup).toContain(`width:${CARD * unit}px;height:${CARD * unit}px`)
    expect(INK * unit).toBeLessThan(INK)
  })
})
