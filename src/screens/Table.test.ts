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

const html = (state: TableState, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(Table, {
      state,
      onAction: () => undefined,
      onAway: () => undefined,
      onMove: () => undefined,
      onDealerMove: () => undefined,
      ...props,
    }),
  )

const times = (markup: string, needle: string) => markup.split(needle).length - 1

/** The opening tag that carries `needle`, as the browser would receive it. */
function tagFor(markup: string, needle: string): string {
  const at = markup.indexOf(needle)
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1)
}

/** The opening tag of the element whose text is exactly `label`. */
function buttonFor(markup: string, label: string): string {
  const at = markup.indexOf(`>${label}<`)
  return markup.slice(markup.lastIndexOf('<', at), at + 1)
}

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

/**
 * The two controls designs/134 moves and adds: the seat number becomes the way
 * into the move sheet, and 離席 sits at the right end of the badge row with four
 * states of its own.
 */
describe('the seat button', () => {
  it('is the seat this device holds, 30 tall on the top line’s right end', () => {
    // 〔4番 ⌄〕 at the position the plain number used to have (designs/134,
    // palm-away-states): right 24, 30 tall, fully rounded, with the chevron
    // drawn rather than typed.
    const chip = tagFor(html(dealt), 'aria-label="4番から席を移動"')
    expect(chip).toContain('right:calc(100% / 390 * 24)')
    expect(chip).toContain('top:calc(100% / 844 * 33)')
    expect(chip).toContain('height:30px')
    expect(chip).toContain('border-radius:15px')
  })

  it('says where the seat is going without moving the number it holds', () => {
    // 〔4番 → 7番〕 while the request waits: which seat this is stays the room's
    // to move, and it does not move until the deal does.
    const waiting = html({ ...dealt, moveTo: 6 })
    expect(waiting).toContain('>4番<')
    expect(waiting).toContain('>7番<')
    // The arrow is a path, not a glyph: no font on the phone can decide whether
    // the screen has one.
    expect(waiting).toContain('M0.75 4H12.25M8.5 1 11.5 4 8.5 7')
  })

  it('is not drawn as a change of seat when no move is waiting', () => {
    expect(html(dealt)).not.toContain('M0.75 4H12.25M8.5 1 11.5 4 8.5 7')
  })
})

describe('the away button', () => {
  it('sits at the right end of the badge row', () => {
    const button = tagFor(html(dealt), 'top:calc(100% / 844 * 74)')
    expect(button).toContain('right:calc(100% / 390 * 24)')
    expect(button).toContain('height:36px')
    expect(button).toContain('border-radius:18px')
  })

  it('is pressable while this seat holds no hand', () => {
    const button = tagFor(html({ ...dealt, canAway: true, isTurn: false }), 'top:calc(100% / 844 * 74)')
    expect(button).toContain('opacity:1')
    expect(button).not.toContain('disabled')
  })

  it('drops to 40% while this seat holds a hand', () => {
    // The room refuses a step away from a hand, so the button says so before it
    // is pressed rather than after.
    const button = tagFor(html({ ...dealt, canAway: false }), 'top:calc(100% / 844 * 74)')
    expect(button).toContain('opacity:0.4')
    expect(button).toContain('disabled')
  })

  it('says 復席 for a seat that stepped away, and is pressable again', () => {
    const away = html({ ...dealt, away: true, canAway: false })
    expect(away).toContain('>復席<')
    const button = tagFor(away, 'top:calc(100% / 844 * 74)')
    expect(button).toContain('opacity:1')
    expect(button).toContain('font-weight:600')
  })

  it('leaves the screen while the cards are lifted', () => {
    // designs/134, palm-table-peek: the peeked screen carries no away button, so
    // what is under the thumb is the cards and nothing else. It fades rather
    // than vanishing, which is why it is drawn at 0.
    const peeking = html(dealt, { peek: true })
    const button = tagFor(peeking, 'top:calc(100% / 844 * 74)')
    expect(button).toContain('opacity:0')
    expect(button).toContain('pointer-events:none')
  })
})

describe('the action row', () => {
  it('drops every button this seat cannot press to 40%', () => {
    // The row used to hold three pills at full strength through the other seats'
    // turns, which read as three things to press.
    const waiting = html({ ...dealt, isTurn: false, canAway: true })
    for (const label of ['フォールド', 'チェック', 'レイズ']) {
      expect(buttonFor(waiting, label)).toContain('opacity:0.4')
    }
    const mine = html({ ...dealt, isTurn: true })
    for (const label of ['フォールド', 'チェック', 'レイズ']) {
      expect(buttonFor(mine, label)).toContain('opacity:1')
    }
  })
})

describe('the word for whose turn it is', () => {
  it('says BB待ち for a seat that is back and waiting for the big blind', () => {
    expect(html({ ...dealt, waitingForBigBlind: true, toAct: 5 })).toContain('>BB待ち<')
    // It outranks the seat that is to act: the wait is this seat's own news.
    expect(html({ ...dealt, waitingForBigBlind: true, toAct: 5 })).not.toContain('>6番の番<')
  })
})

describe('a move the deal dropped', () => {
  it('is said in a line of its own above the bet', () => {
    expect(html(dealt, { notice: '7番は埋まりました' })).toContain('7番は埋まりました')
    expect(html(dealt)).not.toContain('埋まりました')
  })
})
