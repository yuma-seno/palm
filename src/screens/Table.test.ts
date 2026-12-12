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
    expect(times(markup, '--deal-from:calc(100dvh / 844 * -286)')).toBe(2)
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

describe('a seat that is not to act', () => {
  const waiting = { ...dealt, isTurn: false, toAct: 3 }

  it('is offered no action at all, rather than a hand of dead buttons', () => {
    // designs/111, rule 15: the row is not dimmed, it is not there. The place it
    // would take is kept, so nothing above or below it moves.
    const markup = html(waiting)
    expect(markup).not.toContain('フォールド')
    expect(markup).not.toContain('コール')
    expect(markup).not.toContain('レイズ')
    expect(markup).not.toContain('チェック')
  })

  it('says whose turn it is where your own turn is said, in grey', () => {
    // Same place, same size, colour only: 朱 is this seat's turn and nothing
    // else, so somebody else's is not a second size of word.
    const mine = html({ ...dealt, isTurn: true })
    expect(mine).toContain('あなたの番')
    expect(mine).toContain('color:var(--acc)')

    const theirs = html(waiting)
    expect(theirs).toContain('4番の番')
    expect(theirs).toContain('color:var(--muted)')
    expect(times(mine, 'font-size:20px')).toBe(1)
    expect(times(theirs, 'font-size:20px')).toBe(1)
  })

  it('keeps the bet and the stack where the turn found them', () => {
    // The bet is dimmed by what is in it, not by whose turn it is: a bet of 5 is
    // the chips in front of you whether or not you may move them, and it does
    // not brighten when the turn arrives (rule 15).
    expect(html({ ...dealt, bet: 5, isTurn: false })).not.toContain('opacity:0.45')
    expect(html({ ...dealt, bet: 5, isTurn: true })).not.toContain('opacity:0.45')
    // A bet of nothing, though, is not a bet to read.
    expect(times(html({ ...dealt, bet: 0, isTurn: true }), 'opacity:0.45')).toBe(1)
  })
})

describe('the row of actions', () => {
  it('offers check and raise, and no fold, when there is nothing to call', () => {
    // designs/111, rule 16: with nothing to call there is nothing to fold to, so
    // the choice is two rather than three — not a fold that greys out.
    const markup = html({ ...dealt, isTurn: true, callAmount: 0, bet: 0, currentBet: 0 })
    expect(markup).toContain('チェック')
    expect(markup).toContain('レイズ')
    expect(markup).not.toContain('フォールド')
  })

  it('keeps the fold when there is a call to make', () => {
    const markup = html({ ...dealt, isTurn: true, callAmount: 250 })
    expect(markup).toContain('フォールド')
    expect(markup).toContain('コール 250')
    expect(markup).toContain('レイズ')
  })

  it('lays the two choices out in the design’s 165, and the three in its 108', () => {
    // Both rows span the 342 between the margins: 165 + 12 + 165, and
    // 108 + 9 + 108 + 9 + 108. The buttons are 58 tall either way.
    expect(html({ ...dealt, isTurn: true, callAmount: 0, bet: 0 })).toContain('gap:12px')
    expect(html({ ...dealt, isTurn: true, callAmount: 250 })).toContain('gap:9px')
    expect(times(html({ ...dealt, isTurn: true, callAmount: 250 }), 'height:58px')).toBe(3)
  })
})

describe('the pair of cards', () => {
  it('keeps the left card over the right, so its corner is not covered', () => {
    // designs/111, rule 18: the rank and the pip are read in the bottom-right
    // corner, which is the edge the next card covers.
    const markup = html(dealt)
    expect(markup).toContain('z-index:2')
    expect(markup).toContain('z-index:1')
    expect(markup.indexOf('z-index:2')).toBeLessThan(markup.indexOf('z-index:1'))
  })

  it('is the design’s 150 wide while it is face down', () => {
    expect(html(dealt)).toContain('width:150px')
  })

  it('keeps its own stacking context, so the raise sheet can cover it', () => {
    // The cards' left-over-right z-index otherwise escapes the hand and paints
    // the pair over the raise sheet laid down after it (issue #175).
    expect(html(dealt)).toContain('isolation:isolate')
  })
})
