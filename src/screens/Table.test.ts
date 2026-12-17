import i18next from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {describe, expect, it } from 'vitest'
import { Table } from './Table'
import type { TableState } from '../game'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')


/**
 * The table a hand starts on, for one seat: the state the room sends once the
 * ante and the blinds have been posted and two cards dealt (issue #123).
 */
const dealt: TableState = {
  roomId: '7QF2',
  phase: 'preflop',
  seat: 3,
  hand: 1,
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

const html = (state: TableState, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(Table, {
      state,
      ...props,
      onAction: () => undefined,
      onAway: () => undefined,
      onMove: () => undefined,
      onDealerMove: () => undefined,
      onRevive: () => undefined,
      onLeave: () => undefined,
      ...props,
    }),
  )

const times = (markup: string, needle: string) => markup.split(needle).length - 1

/** The opening tag that carries `needle`, as the browser would receive it. */
function tagFor(markup: string, needle: string): string {
  const at = markup.indexOf(needle)
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1)
}

describe('the hand being dealt on the table', () => {
  it('shows the blind this seat posted, with the ante kept out of it', () => {
    // palm-motion, strip A: the 5 ante goes to the pot, not onto the BB's
    // number. The number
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
    expect(times(markup, '--deal-from:calc(var(--u) * -286)')).toBe(2)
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
 * The odds card and the hand beside it (designs/111, rule 18). A place on this
 * screen is a share of the frame's height and a size is a share of its width, so
 * the bottom of the screen is where the two come apart on a glass squarer than
 * the design's (issue #271).
 */
describe('the bottom row', () => {
  it('keeps the odds card, last row and all, inside the frame on any glass', () => {
    // At 3:2 the frame is worth 585 design px of height: the design's 606 is 420
    // there, while the card's 188 is taken off the width and stays 188, so its
    // bottom would land 22 past the frame's edge with the four-of-a-kind row in
    // it. The card gives way to the frame's bottom less its own 200 — its 188
    // and a 12 foot — and is 385 instead.
    expect(html(dealt, { peek: true })).toContain(
      'top:min(calc(100% / 844 * 606), calc(100% - calc(var(--u) * 200)))',
    )
  })

  it('gives the lifted hand the same band under it, and leaves the rest where the design put it', () => {
    // The pair's lifted place is the card's top plus the design's 16, so the hand
    // rises with the card rather than out of the line the design drew.
    expect(html(dealt, { peek: true })).toContain(
      'top:calc(min(calc(100% / 844 * 606), calc(100% - calc(var(--u) * 200))) + calc(var(--u) * 16))',
    )
    // At rest it is not lifted for the odds and it stands below the row of
    // answers, so it keeps the design's own 600: brought up to the frame's
    // bottom on a 3:2 frame the cards would be drawn over the buttons, and the
    // hand is the surface a press on them would land on.
    expect(html(dealt)).toContain('top:calc(100% / 844 * 600)')
  })
})

/**
 * The two controls designs/134 moves and adds: the seat number becomes the way
 * into the move sheet, and the away button sits at the right end of the badge row
 * with four
 * states of its own.
 */
describe('the seat button', () => {
  it('is the seat this device holds, 30 tall on the top line’s right end', () => {
    // `[seat 4 ⌄]` at the position the plain number used to have (designs/134,
    // palm-away-states): right 24, 30 tall, fully rounded, with the chevron
    // drawn rather than typed.
    const chip = tagFor(html(dealt), `aria-label="${i18next.t('seat.moveFrom', { seat: 4 })}"`)
    expect(chip).toContain('right:calc(100% / 390 * 24)')
    expect(chip).toContain('top:calc(100% / 844 * 33)')
    expect(chip).toContain('height:calc(var(--u) * 30)')
    expect(chip).toContain('border-radius:calc(var(--u) * 15)')
  })

  it('says where the seat is going without moving the number it holds', () => {
    // `[seat 4 → 7]` while the request waits: which seat this is stays the room's
    // to move, and it does not move until the deal does.
    const waiting = html({ ...dealt, moveTo: 6 })
    expect(waiting).toContain(`>${i18next.t('seat.number', { seat: 4 })}<`)
    expect(waiting).toContain(`>${i18next.t('seat.number', { seat: 7 })}<`)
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
    expect(button).toContain('height:calc(var(--u) * 36)')
    expect(button).toContain('border-radius:calc(var(--u) * 18)')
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

  it('says the seat is back for one that stepped away, and is pressable again', () => {
    const away = html({ ...dealt, away: true, canAway: false })
    expect(away).toContain(`>${ja.away.back}<`)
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

describe('the word for whose turn it is', () => {
  it('says it waits for the big blind when the seat is back and the blind is due', () => {
    expect(html({ ...dealt, waitingForBigBlind: true, toAct: 5 })).toContain(
      `>${ja.table.waitingBigBlind}<`,
    )
    // It outranks the seat that is to act: the wait is this seat's own news.
    expect(html({ ...dealt, waitingForBigBlind: true, toAct: 5 })).not.toContain(
      `>${i18next.t('table.seatTurn', { seat: 6 })}<`,
    )
  })
})

describe('a move the deal dropped', () => {
  it('is said in a line of its own above the bet', () => {
    const taken = i18next.t('room.seatGone', { seat: 7 })
    expect(html(dealt, { notice: taken })).toContain(taken)
    expect(html(dealt)).not.toContain(ja.room.seatGone.split('{{seat}}')[1])
  })
})

describe('a seat that is not to act', () => {
  const waiting = { ...dealt, isTurn: false, toAct: 3 }

  it('is offered no action at all, rather than a hand of dead buttons', () => {
    // designs/111, rule 15: the row is not dimmed, it is not there. The place it
    // would take is kept, so nothing above or below it moves.
    const markup = html(waiting)
    expect(markup).not.toContain(ja.table.fold)
    expect(markup).not.toContain(ja.table.call.split(' ')[0])
    expect(markup).not.toContain(ja.table.raise)
    expect(markup).not.toContain(ja.table.check)
  })

  it('says whose turn it is where your own turn is said, in grey', () => {
    // Same place, same size, colour only: the accent is this seat's turn and nothing
    // else, so somebody else's is not a second size of word.
    const mine = html({ ...dealt, isTurn: true })
    expect(mine).toContain(ja.table.yourTurn)
    expect(mine).toContain('color:var(--acc)')

    const theirs = html(waiting)
    expect(theirs).toContain(i18next.t('table.seatTurn', { seat: 4 }))
    expect(theirs).toContain('color:var(--muted)')
    expect(times(mine, 'font-size:calc(var(--u) * 20)')).toBe(1)
    expect(times(theirs, 'font-size:calc(var(--u) * 20)')).toBe(1)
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
  it('offers check and bet, and no fold, when there is nothing to call', () => {
    // designs/111, rule 16: with nothing to call there is nothing to fold to, so
    // the choice is two rather than three — not a fold that greys out. The third
    // button is a bet: nobody has bet the street, so there is nothing to raise.
    const markup = html({ ...dealt, isTurn: true, callAmount: 0, bet: 0, currentBet: 0 })
    expect(markup).toContain(ja.table.check)
    expect(markup).toContain(ja.table.betLabel)
    expect(markup).not.toContain(ja.table.fold)
  })

  it('keeps the fold and the raise when there is a call to make', () => {
    const markup = html({ ...dealt, isTurn: true, callAmount: 250 })
    expect(markup).toContain(ja.table.fold)
    expect(markup).toContain(i18next.t('table.call', { amount: '250' }))
    expect(markup).toContain(ja.table.raise)
  })

  it('names the big blind’s option a raise, and does not call it a bet', () => {
    // The bet brought back to the big blind: nothing to call, and the blind it
    // posted is a bet already, so the one aggressive choice is a raise — sized
    // against the round it has to match rather than against the pot. A street
    // nobody has bet is the only one that opens with a bet (see above).
    const markup = html({ ...dealt, isTurn: true, callAmount: 0, bet: 20, currentBet: 20 })
    expect(markup).toContain(ja.table.check)
    expect(markup).toContain(ja.table.raise)
    // Bet is the band's own label over the chips in front of the seat; the row
    // of actions says it nowhere.
    expect(times(markup, ja.table.betLabel)).toBe(1)
  })

  it('lays the two choices out in the design’s 165, and the three in its 108', () => {
    // Both rows span the 342 between the margins: 165 + 12 + 165, and
    // 108 + 9 + 108 + 9 + 108. The buttons are 58 tall either way.
    expect(html({ ...dealt, isTurn: true, callAmount: 0, bet: 0 })).toContain('gap:calc(var(--u) * 12)')
    expect(html({ ...dealt, isTurn: true, callAmount: 250 })).toContain('gap:calc(var(--u) * 9)')
    expect(times(html({ ...dealt, isTurn: true, callAmount: 250 }), 'height:calc(var(--u) * 58)')).toBe(3)
  })
})

describe('the sheet the row opens', () => {
  it('sizes a bet against the pot and a raise against the size to match', () => {
    // Nothing to call: the pot is the axis, half of 600 is the reference.
    const betting = html(
      { ...dealt, isTurn: true, pot: 600, bet: 0, currentBet: 0, callAmount: 0, minBet: 10, stack: 2000 },
      { raise: true },
    )
    expect(betting).toContain(
      i18next.t('raise.sizing', { amount: '300', basis: ja.table.pot, multiple: '0.5' }),
    )

    // Something to call: the axis is the 500 the round costs to match, and three
    // times it is the reference — not three times the pot in the middle.
    const raising = html(
      { ...dealt, isTurn: true, pot: 600, bet: 0, currentBet: 500, callAmount: 500, minBet: 1000, stack: 2000 },
      { raise: true },
    )
    expect(raising).toContain(
      i18next.t('raise.sizing', { amount: '1,500', basis: ja.raise.size, multiple: '3' }),
    )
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

describe('the board a dealerless room deals to every phone', () => {
  const flop: TableState = {
    ...dealt,
    phase: 'flop',
    community: [
      { rank: 12, suit: 's' },
      { rank: 9, suit: 'h' },
      { rank: 3, suit: 'h' },
    ],
    isTurn: true,
  }
  /** One slot of the band, card or dashed: five of these are the row. */
  const slot = 'calc(100% / 844 * 346)'
  /** The pot's label and its value, from the design's 300 and 332 baselines. */
  const potLabel = 'calc(100% / 844 * 292)'
  const potValue = 'calc(100% / 844 * 311.6)'

  it('takes the five slots before the flop, so the row never moves as the streets come', () => {
    // designs/142 §2: an empty board is five dashed slots, not nothing — the
    // cards are dealt into the boxes they will be read in. §4 puts the pot above
    // them, and the pot is the band's name, so there is no second label.
    const markup = html(dealt)
    expect(times(markup, slot)).toBe(5)
    expect(times(markup, '1px dashed')).toBe(5)
    expect(markup).toContain(ja.table.pot)
    expect(markup).toContain(potLabel)
    expect(times(markup, ja.table.pot)).toBe(1)
  })

  it('shows the cards that have been opened, in the design’s band', () => {
    // Flop: three faces at y346 and the two slots still to come, dashed. The
    // band is the room between the numbers and the row of actions, and the cards
    // start below the pot rather than at the design's old 330.
    const markup = html(flop)
    expect(times(markup, slot)).toBe(5)
    expect(times(markup, '1px dashed')).toBe(2)
    // The row is placed from the margin in one measure — the 24 margin as the
    // screen's share of it, then 70 of card and air in px — so that the air is
    // eight whatever the screen's width (Board.test.ts measures the row at 360
    // and 428). Before the band is measured it is the design's 62 and 70.
    expect(markup).toContain('left:calc(calc(100% / 390 * 24) + 70px)')
    expect(markup).toContain('left:calc(calc(100% / 390 * 24) + 280px)')
    // Three faces 62 wide and two empty boxes the same size, the last ending
    // flush with the right margin: 24 + 4×70 + 62 = 366.
    expect(times(markup, '<svg width="62" height="89.28"')).toBe(3)
    expect(times(markup, 'width:62px')).toBe(2)
  })

  it('writes the pot in the accent above the board, because a call is priced against it', () => {
    // A room with no dealer has no screen that draws the pot, and the call and
    // the raise are both sized against it: it sits on the band, under the words
    // that name it. It is drawn after the cards rather than before them, so a
    // card on its way down to the row passes behind the number instead of across
    // it (issue #226): the row is what is being dealt, the pot is what is read.
    const markup = html({ ...flop, pot: 1250 })
    expect(markup).toContain(potValue)
    expect(markup).toContain('font-size:calc(var(--u) * 28)')
    expect(markup).toContain('1,250')
    expect(markup.indexOf(ja.table.pot)).toBeLessThan(markup.indexOf('1,250'))
    expect(markup.indexOf(slot)).toBeLessThan(markup.indexOf('1,250'))
  })

  it('draws no band at all in a room with a dealer', () => {
    // The dealer's screen is the board in that room (designs/142 §1), and the
    // pot it draws there is the same one: a second copy on every player's phone
    // would be the same cards and the same chips twice.
    const markup = html({ ...flop, hasDealer: true })
    expect(times(markup, slot)).toBe(0)
    expect(markup).not.toContain(ja.table.pot)
  })

  it('stays lit while the cards are lifted, because the odds are counted on it', () => {
    // designs/142 §3: the veil goes back over the felt and takes the numbers,
    // the buttons and the badge with it, but the board is what the two cards in
    // hand are read against — and the pot is what the raise is sized against. In
    // a screen of absolutely placed parts it is the document order that decides
    // which of them the veil covers.
    const markup = html(flop, { peek: true })
    const veil = markup.indexOf('class="layer"')
    expect(markup.indexOf(ja.table.pot)).toBeGreaterThan(veil)
    expect(markup.indexOf(slot)).toBeGreaterThan(veil)
  })

  it('takes the way out with it, in the design’s 120ms', () => {
    const lifted = awayButton(html(flop, { peek: true }))
    expect(lifted).toContain('opacity:0')
    expect(lifted).toContain('pointer-events:none')
    expect(lifted).toContain('transition:opacity 120ms var(--ease-out)')

    const resting = awayButton(html(flop))
    expect(resting).toContain('opacity:1')
    expect(resting).toContain('transition:opacity 120ms var(--ease-out)')
  })

  it('keeps the way out off the band the board takes', () => {
    // designs/142 draws it under the seat's number at the top right (#141's
    // placement), which is the strip the board's five cards need.
    const away = awayButton(html(flop))
    expect(away).toContain('top:calc(100% / 844 * 74)')
  })
})

/**
 * The hand that took the last of this seat's chips: it is dealt nothing, so the
 * band it would act from is the one question it has left.
 */
describe('the seat that has been cleaned out', () => {
  const cleaned: TableState = {
    ...dealt,
    stack: 0,
    holeCards: [],
    post: null,
    isTurn: false,
    canAway: true,
    busted: true,
  }

  it('asks whether to buy back in or give the seat up', () => {
    const markup = html(cleaned)
    expect(markup).toContain(ja.busted.title)
    expect(markup).toContain(ja.busted.revive)
    expect(markup).toContain(ja.busted.leave)
  })

  it('asks nothing while the seat still has chips', () => {
    expect(html(dealt)).not.toContain(ja.busted.revive)
    expect(html(dealt)).not.toContain(ja.busted.leave)
  })

  it('takes the bottom of the screen, under the row of actions', () => {
    // From 646, which is under everything a hand leaves drawn: nothing of the
    // table this seat is not in is left for it to press.
    const sheet = tagFor(html(cleaned), 'top:calc(100% / 844 * 646)')
    expect(sheet).toContain('background:var(--bg-950)')
    expect(sheet).toContain('border-top-left-radius:calc(var(--u) * 24)')
  })
})

/** The way-out button's own tag, from where it is written on the screen. */
function awayButton(markup: string): string {
  const end = markup.indexOf(ja.away.away)
  return markup.slice(markup.lastIndexOf('<button', end), end)
}

/**
 * Every part of the table and every word on it is a multiple of one design px of
 * the frame the screen is drawn in (`u()` in ui/design.ts): the table is the same
 * table on any glass, in either orientation, rather than a layout that holds
 * still while its parts do not.
 */
/**
 * A length the screen sets in CSS px rather than as a multiple of the frame's
 * design px. A font size is only the one that is easiest to notice: a gap, a
 * padding and a line box are lengths too, and a line box left at 28 sits its word
 * low in a box that has shrunk.
 */
const FIXED_PX = /(?:font-size|line-height|gap|padding|margin|letter-spacing)[a-z-]*:[^;"]*\dpx/

describe('the sizes on the table', () => {
  it('are all multiples of one design px of the frame', () => {
    // A length in px here would be a part that does not move when the rest does —
    // a box, a gap, a line box as much as a word. The cards draw their rank in the
    // units of their own viewBox — the card's size, which is itself a share of the
    // frame — and a border is a hairline.
    const streets: TableState[] = [
      dealt,
      { ...dealt, isTurn: true },
      { ...dealt, isTurn: true, community: [{ rank: 12, suit: 's' }, { rank: 9, suit: 'h' }, { rank: 3, suit: 'h' }] },
    ]
    for (const state of streets) {
      expect(html(state)).not.toMatch(FIXED_PX)
    }
    // …and every sheet a street can lay over it: the raise's, the move's, and the
    // bust that takes the table away.
    for (const props of [{ sheet: true }, { sheet: true, moveTo: 7 }, { busted: true }]) {
      expect(html({ ...dealt, moveTo: props.moveTo ?? null }, props)).not.toMatch(FIXED_PX)
    }
  })

  it('draws the turn, the badge row and the actions at that scale', () => {
    const markup = html({ ...dealt, isTurn: true })
    expect(markup).toContain('font-size:calc(var(--u) * 20)')
    expect(markup).toContain('height:calc(var(--u) * 48)')
    expect(markup).toContain('height:calc(var(--u) * 58)')
  })
})
