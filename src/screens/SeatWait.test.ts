import i18next from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { SeatWait } from './SeatWait'
import { FrameContext } from '../ui/Stage'
import { appFrame } from '../ui/frame'
import type { Frame } from '../ui/frame'
import type { TableState } from '../game'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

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

const html = (state: TableState, sheet = false, frame?: Frame, armed = false) =>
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
        armed,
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
  const at = markup.indexOf(`aria-label="${i18next.t('seat.number', { seat })}"`)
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
    expect(html({ ...waiting, waitingForBigBlind: true })).toContain(ja.wait.untilBigBlind)
    expect(html(waiting)).not.toContain(ja.wait.untilBigBlind)
  })

  it('offers the first deal to a seat, rather than starting the room itself', () => {
    // designs/142 §4: a dealerless room has nobody to wait on, so naming one
    // would be a promise the room does not keep. It does not start itself either
    // — the table's first hand is a seat's — and a room with no dealer is the
    // only room a seat is offered it in: a room with a dealer deals from its
    // board (issue #252).
    expect(html(waiting)).not.toContain(ja.deal.first)
    // designs/249 v4: the line says how many are still missing rather than the
    // rule the room keeps, and it says nothing once the room has them.
    expect(html(waiting)).toContain(i18next.t('wait.missing', { rest: 1 }))
    expect(html(waiting)).not.toContain(ja.wait.dealerStarts)

    // Two seats with someone in them is what makes it dealable — the engine's
    // own count (`canDeal`), and not every one of the ten this room has.
    const offered = html({ ...waiting, dealer: { canDeal: true } })
    expect(offered).toContain(ja.deal.first)
  })

  it('still waits for the person who holds the dealer', () => {
    // Issue #252: a room with a dealer deals its first hand from the board, so no
    // seat of that room — the account's own included — is offered the press.
    const markup = html({ ...waiting, hasDealer: true })
    expect(markup).toContain(ja.wait.dealerStarts)
    expect(markup).not.toContain(ja.deal.first)
  })

  it('names the seat holding a settled hand’s next deal, and not the dealer', () => {
    // Issue #260: the seat that won a showdown, left the result screen and took a
    // seat again was not dealt into that hand, so this is the screen it is sent —
    // holding the next deal all the same. The press says which hand it is, and
    // the line names this seat rather than a dealer that does not deal it.
    const reseated = html({
      ...waiting,
      hand: 4,
      hasDealer: true,
      dealer: { canDeal: true },
      taken: [true, true, false, false, false, false, false, false, false, false],
    })
    expect(reseated).toContain(ja.deal.nextHand)
    expect(reseated).toContain(ja.wait.youDeal)
    expect(reseated).not.toContain(ja.wait.dealerStarts)
  })

  it('leaves the first deal to a seat of a dealerless room to name itself', () => {
    // The same press on the room's first hand is "deal", and no line claims a
    // hand has been played: the count of missing seats is what that wait says.
    const first = html({ ...waiting, dealer: { canDeal: true } })
    expect(first).toContain(ja.deal.first)
    expect(first).not.toContain(ja.deal.nextHand)
    expect(first).not.toContain(ja.wait.youDeal)
  })


  it('shows the room’s code and QR to the next person who joins', () => {
    // designs/144 and the dealer's board while the seats fill: a room with no
    // board has nowhere else to draw the pair, so the wait does — the code to
    // read out, and the plate a camera takes at arm's length.
    const markup = html(waiting)
    expect(markup).toContain(`aria-label="${i18next.t('invite.qrLabel', { code: '7QF2' })}"`)
    expect(markup).toContain('7QF2')
    // designs/249 v4: the code is written under the plate and nothing says what
    // it is for — the plate and the four characters are the two ways in.
    expect(markup).not.toContain(ja.join.typeCode)
    expect(markup).not.toContain(`${ja.dealer.code}<`)
    expect(markup).toContain('width:calc(var(--u) * 120);height:calc(var(--u) * 120)')
  })

  it('opens the full sheet from the card, and nothing until it is pressed', () => {
    // The sheet is the bigger QR, the address, and the two ways to pass it on.
    expect(html(waiting)).not.toContain(ja.invite.title)
    expect(html(waiting, true)).toContain(ja.invite.title)
  })

  it('leaves the count to the ring, and gives the ring its name', () => {
    // The ring draws every seat the room sent as taken, so a line under it
    // counting the same seats said the same thing twice (issue #231). What a
    // face says to the eye has to be said to a reader too: a seat is named by
    // its number and a taken seat only by `disabled`, so the count is the ring's
    // own name.
    const markup = html(waiting)
    expect(markup).toContain('role="group"')
    const one = i18next.t('wait.seated', { seated: 1 })
    expect(markup).toContain(`aria-label="${one}"`)
    expect(markup).not.toMatch(new RegExp(`>${one}<`))
    expect(html({ ...waiting, taken: [true, true, true, ...waiting.taken.slice(3)] })).toContain(
      `aria-label="${i18next.t('wait.seated', { seated: 3 })}"`,
    )
  })

  it('brings a seat that stepped away back, on the one screen the room draws', () => {
    // A room that fell back to the wait because too few players are left draws no
    // table and no showdown, and both of those are where the way back lives. Without it
    // here the seat could not be dealt to again, so the line under the ring is the
    // press that brings it back.
    expect(html(waiting)).not.toContain(ja.away.back)
    const away = html({ ...waiting, away: true })
    expect(away).toContain(ja.away.back)
    // The seat's own condition, rather than the room's: what it has to do first.
    expect(away).not.toContain(ja.wait.missing.split('{{rest}}')[1])
  })

  it('asks a cleaned-out seat the question the fallback would otherwise bury', () => {
    // The hand that took this seat's chips is the one that took the room down to
    // one player to deal to, so the room is on the wait — and neither the table
    // nor the showdown, which ask this question, is drawn on it. A seat with
    // nothing to buy back is not asked, and the room's own code stays above it.
    expect(html(waiting)).not.toContain(ja.busted.revive)
    const busted = html({ ...waiting, stack: 0, busted: true })
    expect(busted).toContain(ja.busted.title)
    expect(busted).toContain(ja.busted.revive)
    expect(busted).toContain(ja.busted.leave)
    expect(busted).toContain(`${ja.dealer.code} 7QF2`)
  })

  it('offers to disband the room beside the way out of the seat', () => {
    // A room with no dealer screen has no other place to end the table from, and
    // the room takes the ask from a seat while it is waiting for people. The two
    // are different answers only while somebody else is in the room.
    const markup = html({ ...waiting, taken: [false, true, true, ...waiting.taken.slice(3)] })
    expect(markup).toContain(ja.leave.close)
    expect(markup).toContain(ja.leave.label)
  })

  it('asks a seat on its own once, and says that the room goes with it', () => {
    // Leaving is closing when there is nobody left behind: a room with no dealer
    // has nothing left to keep, so the second button would be the same answer
    // said twice (designs/249 v4).
    const markup = html(waiting)
    expect(markup).toContain(ja.leave.label)
    expect(markup).not.toContain(ja.leave.close)
    // …and the question says what the press does.
    expect(html(waiting, false, undefined, true)).toContain(ja.leave.lastOut)
  })

  it('keeps both ways out for a lone seat when a dealer holds the table', () => {
    // The room stays after its last seat goes while a dealer is there to seat the
    // next player (`leave` in worker/room.ts), so the two presses are still two
    // results — and a seat told that leaving closes the table would be told
    // something that does not happen.
    const markup = html({ ...waiting, hasDealer: true })
    expect(markup).toContain(ja.leave.label)
    expect(markup).toContain(ja.leave.close)
    expect(markup).not.toContain(ja.leave.lastOut)
    // The plate is the room's size either way: one seat is one seat.
    expect(markup).toContain('width:calc(var(--u) * 120);height:calc(var(--u) * 120)')
  })

  it('says nothing the ring already says', () => {
    // The paper seat is this device's seat, and the header no longer repeats its
    // number: the screen once said "seat 3 has sat down" under a seat that is
    // filled and numbered (designs/249 v4), and the count is the ring's name now.
    expect(html(waiting)).not.toContain(ja.seat.number.replace('{{seat}}', '3') + ':')
  })
})

/**
 * The plate the invite's QR is drawn on (designs/249 v4). It is design px of the
 * frame, so a camera reads the same band round the ink at any size the frame is
 * drawn at, and it is drawn at two sizes: the table's while the table has one
 * seat, and the ring of seats' once it has more.
 */
describe('the plate the invite’s QR is drawn on', () => {
  const CARD = 120

  it('is the bigger one while the table has one seat', () => {
    expect(html(waiting)).toContain(`width:calc(var(--u) * ${CARD});height:calc(var(--u) * ${CARD})`)
  })

  it('gives the ring the room once a second seat is taken', () => {
    const markup = html({ ...waiting, taken: [false, true, true, ...waiting.taken.slice(3)] })
    expect(markup).toContain('width:calc(var(--u) * 96);height:calc(var(--u) * 96)')
  })

  it('moves over the design’s beat rather than jumping', () => {
    // designs/249 v4: a plate that changes size and a ring that slides to make
    // the room for it, over 240ms. The preference for less motion is the
    // hook's to answer (`usePrefersReducedMotion`).
    const markup = html(waiting)
    expect(markup).toContain('transition:width 240ms var(--ease-out), height 240ms var(--ease-out)')
    expect(markup).toContain('transition:bottom 240ms var(--ease-out)')
  })
})
