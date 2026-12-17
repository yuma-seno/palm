import i18next from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { USED_LIFT } from '../dealerBoard'
import { FLUSH } from '../../game/hand'
import { PAIR_TOP, Showdown, boardTop, nearSide } from './Showdown'
import { DESIGN_FRAME, SQUAREST_RATIO, TALLEST_RATIO, frameUnit } from '../ui/frame'
import type { ShowdownView, TableState } from '../game'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')


/**
 * The showdown a hand ended on, for one seat: the state the room sends, with
 * nothing in it a player would not be sent.
 */
const ended: TableState = {
  roomId: '7QF2',
  phase: 'showdown',
  seat: 3,
  hand: 4,
  seats: 10,
  taken: [false, false, true, false, false, false, false, false, false, false],
  hasDealer: true,
  dealer: null,
  holeCards: [
    { rank: 14, suit: 's' },
    { rank: 13, suit: 's' },
  ],
  community: [],
  stack: 1875,
  bet: 0,
  pot: 0,
  currentBet: 0,
  isTurn: false,
  toAct: null,
  callAmount: 0,
  minBet: 50,
  smallBlind: 2,
  bigBlind: 5,
  ante: 5,
  post: 'button',
  actionResult: null,
  handCategory: FLUSH,
  wentToShowdown: true,
  delta: 375,
  won: 615,
  away: false,
  waitingForBigBlind: false,
  canAway: true,
  busted: false,
  moveTo: null,
  nextDeal: null,
  showdown: null,
}

const render = (state: TableState) =>
  renderToStaticMarkup(
    createElement(Showdown, {
      state,
      onDealerMove: () => undefined,
      onShowdown: () => undefined,
      onLeave: () => undefined,
      onAway: () => undefined,
      onRevive: () => undefined,
    }),
  )

describe('the showdown of a seat that is away', () => {
  it('offers the way back', () => {
    expect(render({ ...ended, away: true })).toContain(ja.away.back)
  })

  it('offers nothing to a seat that is at the table', () => {
    // The way in is the table's: this screen only undoes an away.
    expect(render(ended)).not.toContain(ja.away.back)
  })
})

/**
 * A hand that took the last of the seat's chips: the result and the cards it lost
 * with are read above, and the band under them is the one question left — buy
 * back in, or give the seat up.
 */
describe('the showdown of a seat that has been cleaned out', () => {
  const cleaned: TableState = {
    ...ended,
    stack: 0,
    delta: -2000,
    won: 0,
    busted: true,
  }

  it('asks whether to buy back in or give the seat up, and keeps the result', () => {
    const markup = render(cleaned)
    expect(markup).toContain(ja.busted.title)
    expect(markup).toContain(ja.busted.revive)
    expect(markup).toContain(ja.busted.leave)
    // The hand that cleaned it out is why the sheet takes the bottom of the
    // screen rather than all of it: the result, the board and its own cards are
    // above it. The result is what the pot paid — nothing — and the chips it left
    // are read under it (issue #252).
    expect(markup).not.toContain('-2,000')
    expect(markup).toContain(i18next.t('showdown.stack', { amount: '0' }))
  })

  it('asks nothing of a seat that still has chips', () => {
    expect(render(ended)).not.toContain(ja.busted.revive)
    expect(render(ended)).not.toContain(ja.busted.leave)
  })
})

/** The result the screen draws: the number itself, and the style it is drawn in. */
function result(markup: string): { number: string | null; style: string } {
  const match = markup.match(/class="num" style="([^"]*)">([^<]*)</)
  return { number: match?.[2] ?? null, style: match?.[1] ?? '' }
}

/**
 * The result is what the pot paid this seat, not what the hand did to its stack
 * (issue #252): a seat that took the pot reads the chips that came out of the
 * middle, without a sign on them, and one the pots paid nothing reads 0 — the
 * stack under it is where the cost of the hand is. The colour and the petals read the
 * same figure, so the screen never shows 0 in the colour of a win.
 */
describe('the result of the hand', () => {
  it('is what the hand paid, with no sign on it', () => {
    // The seat is 375 of stack up on the hand and the room says the hand paid it
    // 615 — the figure the room works out, own live bet left out (issue #252).
    // Nothing is signed, because what a hand paid is never negative.
    const winning = render({ ...ended, delta: 375, won: 615 })
    expect(result(winning).number).toBe('615')
    expect(result(winning).style).toContain('color:var(--acc)')
    expect(winning).toContain('class="layer"')
  })

  it('is 0 for a hand the pots paid nothing, in the colour of a loss', () => {
    const losing = render({ ...ended, delta: -375, won: 0 })
    expect(result(losing).number).toBe('0')
    expect(result(losing).style).not.toContain('var(--acc)')
    expect(losing).not.toContain('class="layer"')
  })
})

/**
 * The same hand read on a board: A♠ K♠ in the seat, Q♠ J♠ 2♥ 9♠ 3♦ out. The
 * flush is A K Q J 9, so three of the five board cards made it and the heart and
 * the 3 did not. A room with no dealer deals the board to the phones in it, which
 * is the room this screen draws one for.
 */
const read: TableState = {
  ...ended,
  hasDealer: false,
  holeCards: [
    { rank: 14, suit: 's' },
    { rank: 13, suit: 's' },
  ],
  community: [
    { rank: 12, suit: 's' },
    { rank: 11, suit: 's' },
    { rank: 2, suit: 'h' },
    { rank: 9, suit: 's' },
    { rank: 3, suit: 'd' },
  ],
}

/** The same board, and a hand a fold settled: no hand name was read on it. */
const folded: TableState = { ...read, handCategory: null, wentToShowdown: false }

const LIFT = 'translateY(calc(var(--u) * -8))'

/** How many board cards the screen draws standing out of the row. */
const lifted = (markup: string) => markup.split(LIFT).length - 1

/**
 * How many of the seat's own cards the screen turns up: the pair is drawn at the
 * showdown's 148, where the board's are the band's own width.
 */
// The pair on the design's frame, under a board standing 291 down (issue #336).
const PAIR_WIDTH = (678 - 291 - 62 * 1.44 - 44 - 44) / 1.44

const turnedUp = (markup: string, width = PAIR_WIDTH) =>
  markup
    .split(`<svg width="${width}" height="${width * 1.44}"`)
    .slice(1)
    // A back carries no rank: the face is the one that names the card.
    .filter((svg) => svg.slice(0, 400).includes('<text')).length

describe('the showdown board', () => {
  it('stands out the board cards the hand was made of', () => {
    expect(lifted(render(read))).toBe(3)
  })

  it('points at nothing when the pot was won without a hand being read', () => {
    expect(lifted(render(folded))).toBe(0)
  })

  it('draws the row in the room between its margins, as the table’s band does', () => {
    // Five slots of one measure, from the band the screen measures, so the two
    // screens agree whatever the phone: the cards a 390 width gives are 62 and
    // 70 (Board.test.ts measures the row at 360, 375 and 428 too). Drawn at a
    // fixed 62 from a position that scaled with the screen, the row left the
    // right margin short of the left on a 375 phone and the cards overlapped on
    // a 320 one.
    const markup = render(read)
    // The measure: the screen less its two margins, and nothing else.
    expect(markup).toContain('left:calc(100% / 390 * 24);right:calc(100% / 390 * 24);top:0;height:0')
    // The row: from the left margin, 70 of card and air in px. The last slot
    // ends where the right margin begins — 24 + 4×70 + 62 = 366.
    for (const at of [0, 70, 140, 210, 280]) {
      expect(markup).toContain(`left:calc(calc(100% / 390 * 24) + ${at}px)`)
    }
    expect(markup.match(/<svg width="62"/g)).toHaveLength(5)
    expect(markup).not.toContain('left:calc(100% / 390 * 304)')
  })

  it('turns the pair up under the board, where the drawing puts it', () => {
    // The hand hangs from the board's bottom edge rather than from the place the
    // drawing gives it: a 390 phone gives a card 62 of width and 89.28 of height,
    // so the edge is at 291 + 89.28 + 44 = 424.28 (designs/259 v4).
    expect(render(read)).toContain(`top:${291 + 62 * 1.44 + 44}px`)
    expect(render(read)).toContain(`<svg width="${PAIR_WIDTH}"`)
  })
})

describe('the cards the result turns up', () => {
  it('turns the seat’s two cards up when the hands were compared', () => {
    expect(turnedUp(render(read))).toBe(2)
  })

  it('leaves them down when a fold settled the hand', () => {
    // What a fold settles is the cards the seats were holding, not the ones the
    // table showed: the board is the hand's either way, and stays.
    const markup = render(folded)
    expect(turnedUp(markup)).toBe(0)
    expect(markup.match(/<svg width="62"/g)).toHaveLength(5)
  })
})

/**
 * A room with a dealer keeps its board on the dealer's screen, which lies on the
 * table where everybody reads it: the result screen of the seats in that room has
 * no board to draw, and draws none — not the cards, and not the band they sit in.
 */
describe('the board of a room with a dealer', () => {
  const hosted: TableState = { ...read, hasDealer: true }

  it('draws no board card at all', () => {
    const markup = render(hosted)
    expect(markup.match(/<svg width="62"/g)).toBeNull()
    expect(markup).not.toContain('border:1px dashed')
    expect(markup).not.toContain(LIFT)
  })

  it('still turns the seat’s own two cards up', () => {
    // The hand was compared, and this screen is the seat's own record of it: only
    // the board is the dealer's screen's. With no board to share the column, the
    // pair is the drawing's 168 (designs/259 v4).
    expect(turnedUp(render(hosted), 168)).toBe(2)
  })

  it('keeps the pair where the drawing puts it, with no board under it to clear', () => {
    // No board to hang under, so the hand is where the design drew it — still
    // fitted to the line below, which on the design's own frame it has room for.
    expect(render(hosted)).toContain(`top:${PAIR_TOP}px`)
    expect(render(hosted)).toContain('<svg width="168"')
  })
})

/**
 * The same hand in a room that deals itself, waiting on nothing: a fold settled
 * it, so the room's own alarm deals the next one five seconds after the change.
 */
const dealtByTheRoom: TableState = {
  ...ended,
  handCategory: null,
  wentToShowdown: false,
  hasDealer: false,
  nextDeal: { since: 1_000, at: 6_000 },
}

afterEach(() => {
  vi.useRealTimers()
})

describe('the wait to the next hand the room deals', () => {
  it('draws nothing of it, at any moment of the wait', () => {
    // The wait is the room's and the screen draws no bar for it (issue #272): a
    // length of the screen's own sits beside an end only the room knows, and the
    // two drift apart from one phone to the next. So the screen the seat waits on
    // is the same at the start of the wait, halfway through it, and at its end.
    vi.useFakeTimers()
    const drawn = (at: number) => {
      vi.setSystemTime(at)
      return render(dealtByTheRoom)
    }
    expect(drawn(3_500)).toBe(drawn(1_000))
    expect(drawn(6_000)).toBe(drawn(1_000))
  })
})

describe('the hand a showdown leaves standing', () => {
  it('offers the next hand to the seat that won it', () => {
    // The room hands the winning seat the deal the same way it hands it to the
    // dealer, so this is the field the screens already read.
    const markup = render({ ...ended, hasDealer: false, dealer: { canDeal: true } })
    expect(markup).toContain(ja.deal.carryOn)
    // The hand is named from the dictionary too, in the language the app is in.
    expect(markup).toContain(ja.hand[FLUSH])
    // The result screen's press is the way on from it, not a hand to name.
    expect(markup).not.toContain(ja.deal.nextHand)
  })

  it('offers it to nobody else at the table', () => {
    const markup = render({ ...ended, hasDealer: false })
    expect(markup).not.toContain(ja.deal.carryOn)
  })

  it('tells the seat holding the room’s dealer that the winner deals', () => {
    // The dealer's account is a player at the result: the deal belongs to the
    // winning seat, so the dealer's phone names whose press the table waits on.
    const markup = render({
      ...ended,
      hasDealer: true,
      dealer: null,
    })
    expect(markup).not.toContain(ja.deal.carryOn)
  })
})

describe('the near side of the showdown', () => {
  /**
   * The design's own frame, and one card of the board as the band draws it: the
   * band is the width less its two 24 margins, five cards and four 8 gaps, which
   * comes to a 62 card for every 390 of width.
   */
  const design = nearSide(DESIGN_FRAME, (62 * DESIGN_FRAME.width) / 390)

  it('is the hand the design draws, on the frame the design was drawn in', () => {
    // designs/111: the two cards 148 wide, hung under a board that ends where the
    // band's cards do.
    // The board stands 291 down (the stack line at 266, 13 tall, 4 of air and the
    // 8 the used cards lift), which leaves the hand 146 rather than 148.
    expect(design.width).toBeCloseTo((678 - 291 - 62 * 1.44 - 44 - 44) / 1.44)
    expect(design.top).toBeCloseTo(291 + 62 * 1.44 + 44)
  })

  it('stays under the board and above the line under it, at every shape a frame is drawn at', () => {
    // A board card is sized from the frame's width and the board's top is a share
    // of its height, so a frame squarer than the design's grows the board down
    // into the hand: the two overlap on a 320 phone and on a square window (issue
    // #241). Wherever the frame is between the bounds, the hand clears both.
    for (let ratio = SQUAREST_RATIO; ratio <= TALLEST_RATIO; ratio += 0.02) {
      const frame = { turned: false, width: 390, height: 390 * ratio }
      const boardCard = 62 * frameUnit(frame)
      const near = nearSide(frame, boardCard)
      const boardBottom = boardTop(frame) + boardCard * 1.44
      const pressTop = (frame.height * 678) / 844
      expect(near.top).toBeGreaterThanOrEqual(boardBottom)
      expect(near.top + near.width * 1.44).toBeLessThanOrEqual(pressTop)
      expect(near.width).toBeLessThanOrEqual(148 * frameUnit(frame) + 0.001)
    }
  })

  it('keeps the cards the hand took clear of the stack line over them, at every shape', () => {
    // The used cards stand 8 out of the row, so the row must start that far under
    // the line and a gap (issue #336). The line is 13 tall at most, set solid.
    for (let ratio = SQUAREST_RATIO; ratio <= TALLEST_RATIO; ratio += 0.02) {
      const frame = { turned: false, width: 390, height: 390 * ratio }
      const unit = frameUnit(frame)
      const lineBottom = (frame.height * 266) / 844 + Math.min(13, 13 * unit)
      expect(boardTop(frame) - USED_LIFT * unit).toBeGreaterThanOrEqual(lineBottom + 4 * unit - 0.001)
    }
  })

  it('is as small as the frame leaves room for, not smaller', () => {
    // On the design's frame the room is more than the hand needs, so the hand is
    // the design's size; a squarer one has to give some of it up.
    const square = { turned: false, width: 390, height: 390 * SQUAREST_RATIO }
    expect(nearSide(square, 62 * frameUnit(square)).width).toBeLessThan(design.width)
  })
})

/**
 * The hand's open sequence (designs/259 v4, issue #267): the pots are paid, but
 * the table has not read them. Every seat is offered the open a second after the
 * action ended, a seat losing to a hand already shown may give its own up instead,
 * and the result is not on the screen until the room reads it.
 */
const seatsOff = Array.from({ length: 10 }, () => false)

const sequence = (over: Partial<ShowdownView> = {}): TableState => ({
  ...ended,
  // Nothing of the result has been sent yet: the room holds it back until the
  // table has turned its cards up.
  handCategory: null,
  delta: 0,
  won: 0,
  stack: 800,
  showdown: {
    since: 1_000,
    openAt: 2_000,
    resultSince: null,
    resultAt: null,
    opened: seatsOff,
    mucked: seatsOff,
    canOpen: true,
    canMuck: false,
    first: false,
    revealed: false,
    ...over,
  },
})


describe('the open sequence', () => {
  it('keeps the seat’s cards face down until it opens them', () => {
    vi.useFakeTimers()
    vi.setSystemTime(2_500)
    const markup = render(sequence())
    expect(turnedUp(markup)).toBe(0)
    expect(markup).toContain(ja.showdown.open)
  })

  it('offers the button a second after the action ended, and not before', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_500)
    expect(render(sequence())).not.toContain(ja.showdown.open)
    vi.setSystemTime(2_500)
    expect(render(sequence())).toContain(ja.showdown.open)
  })

  it('draws nothing of the wait before the button, or of the 3s after the hands open', () => {
    // The two waits are the room's, and the screen draws no bar for either (issue
    // #272): the button appearing and the result arriving are what they say. So
    // nothing on the screen moves as the room's clock runs through either of them.
    vi.useFakeTimers()
    const drawn = (at: number, state: TableState) => {
      vi.setSystemTime(at)
      return render(state)
    }
    // Before the open, with the 1s the room gives the table to read the river.
    const waiting = sequence({ canMuck: true })
    expect(drawn(1_900, waiting)).toBe(drawn(1_500, waiting))
    // And while the opened hands stand, from the result's own start to its end.
    const opened = [...seatsOff]
    opened[3] = true
    const standing = sequence({
      resultSince: 2_000,
      resultAt: 5_000,
      opened,
      canOpen: false,
    })
    expect(drawn(4_500, standing)).toBe(drawn(2_500, standing))
  })

  it('offers muck only to a hand losing to one already shown', () => {
    vi.useFakeTimers()
    vi.setSystemTime(2_500)
    expect(render(sequence({ canMuck: false }))).not.toContain(ja.showdown.muck)
    expect(render(sequence({ canMuck: true }))).toContain(ja.showdown.muck)
  })

  it('turns the seat’s hand up once it has opened, and offers no button after', () => {
    vi.useFakeTimers()
    vi.setSystemTime(2_500)
    // The seat is the one the hand was dealt to: its own flag is the row's.
    const opened = [...seatsOff]
    opened[3] = true
    // No board is drawn in this room, so the pair is the drawing's 168.
    const markup = render(sequence({ opened, canOpen: false }))
    expect(turnedUp(markup, 168)).toBe(2)
    expect(markup).not.toContain(ja.showdown.open)
  })

  it('badges the seat the room offers the first look to', () => {
    vi.useFakeTimers()
    vi.setSystemTime(2_500)
    expect(render(sequence({ first: true }))).toContain(ja.showdown.firstOpen)
    // The badge comes down when the first hand is shown.
    const opened = [...seatsOff]
    opened[0] = true
    expect(render(sequence({ first: true, opened, canOpen: true }))).not.toContain(ja.showdown.firstOpen)
  })

  it('holds the result and the way out until the room has read the hand', () => {
    vi.useFakeTimers()
    vi.setSystemTime(2_500)
    const markup = render(sequence())
    expect(markup).not.toContain('class="num"')
    expect(markup).not.toContain(ja.table.stackLabel)
    expect(markup).not.toContain(ja.leave.label)
    expect(markup).not.toContain(ja.deal.carryOn)
  })

  it('reads the result and offers the way out once the room has', () => {
    const markup = render({
      ...sequence({ revealed: true }),
      handCategory: FLUSH,
      won: 615,
      delta: 375,
      dealer: { canDeal: true },
    })
    expect(markup).toContain('615')
    expect(markup).toContain(ja.table.stackLabel)
    expect(markup).toContain(ja.leave.label)
    expect(markup).toContain(ja.deal.carryOn)
    // The hand is named from the dictionary too, in the language the app is in.
    expect(markup).toContain(ja.hand[FLUSH])
  })

  it('keeps a hand given up face down once the result is read', () => {
    const mucked = [...seatsOff]
    mucked[3] = true
    const markup = render({
      ...sequence({ mucked, revealed: true }),
      handCategory: null,
      won: 0,
    })
    expect(turnedUp(markup, 168)).toBe(0)
    expect(markup).toContain(ja.showdown.muck)
    expect(markup).toContain(ja.leave.label)
  })

  it('names a hand given up as a muck, and keeps its cards down', () => {
    vi.useFakeTimers()
    vi.setSystemTime(2_500)
    const mucked = [...seatsOff]
    mucked[3] = true
    const markup = render(sequence({ mucked, canOpen: false }))
    expect(markup).toContain(ja.showdown.muck)
    expect(turnedUp(markup, 168)).toBe(0)
    expect(markup).not.toContain(ja.showdown.open)
  })
})
