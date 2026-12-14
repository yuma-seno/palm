import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { board, idle, played, shown } from '../dev/Gallery'
import { FrameContext } from '../ui/Stage'
import { DESIGN_FRAME } from '../ui/frame'
import { capped, fitText, t } from '../ui/design'
import { CardSlot, HomeColumn } from '../ui/HomeColumn'
import { ShareSheet } from '../ui/Install'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { PasskeySheet } from '../ui/PasskeySheet'
import { Pill } from '../ui/Pill'
import { RoomCodeSheet } from '../ui/RoomCodeSheet'
import { RoomInvite } from '../ui/RoomInvite'
import { TableCard } from '../ui/TableCard'
import { AfterGame } from './AfterGame'
import { Create } from './Create'
import { Dealer } from './Dealer'
import { Home } from './Home'
import { JoinScan } from './JoinScan'
import { Me } from './Me'
import { RoomClosed } from './RoomClosed'
import { SeatSelect } from './SeatSelect'
import { SeatWait } from './SeatWait'
import { Showdown } from './Showdown'
import { Stats } from './Stats'
import { Table } from './Table'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

const noop = () => undefined

/** The moves the play screens share in the gallery: nothing is connected here either. */
const dealerMoves = {
  onDealerMove: noop,
  onShowdown: noop,
  onAway: noop,
  onMove: noop,
  onRevive: noop,
  onLeave: noop,
}

// A glass with no browser behind it: the room's address for the codes to carry,
// and an iPhone for the install bar to offer itself to. The stand-in stays for
// the whole file, as it does where a sheet is drawn on its own (ui/RoomCode),
// because the sheet's drag arrives as its own module and reaches for the window
// after the last test here has run.

beforeAll(() => {
  vi.stubGlobal('window', {
    location: { origin: 'https://palm.test' },
    matchMedia: () => ({ matches: false }),
    addEventListener: noop,
    // The sheet's drag starts its own listener and stops it after the last test
    // here, so the stand-in has to take both.
    removeEventListener: noop,
  })
  vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5 })
})

/** One screen or part, as it draws itself in a frame. */
function draw(screen: ReactNode): string {
  return renderToStaticMarkup(createElement(FrameContext.Provider, { value: DESIGN_FRAME }, screen))
}

/**
 * Every declaration of every inline style in a piece of markup. A length on a
 * screen is set there and nowhere else: `.css` carries the ground, the felt and
 * the frame, and a screen that needs a size writes it on the element.
 */
function declarations(markup: string): { property: string; value: string }[] {
  return [...markup.matchAll(/style="([^"]*)"/g)].flatMap((match) =>
    match[1]
      .split(';')
      .filter(Boolean)
      .map((declaration) => {
        const at = declaration.indexOf(':')
        return { property: declaration.slice(0, at), value: declaration.slice(at + 1) }
      }),
  )
}

/**
 * The lengths a screen sets for itself, in the words `Dealer.test.ts` and
 * `Table.test.ts` already sweep. Widths and heights are left out because they
 * are px by construction in places — the box a board lies in, a hairline
 * centring a tick — and a word's size is what this file is about.
 */
const LENGTHS = /^(?:font-size|line-height|gap|row-gap|column-gap|padding|margin|letter-spacing)[a-z-]*$/

/** A word's size: the design's own px, and no more — and no more than the room. */
const CAP =
  /^min\((\d+(?:\.\d+)?)px, calc\(var\(--u\) \* (\d+(?:\.\d+)?)\)(?:, \d+(?:\.\d+)?px)?\)$/

/** A length in the frame's own unit, which is the picture's size on any glass. */
const SHARE = /^calc\(var\(--u\) \* \d+(?:\.\d+)?\)$/

/** One cap, as it stands in a value with other lengths round it. */
const ANY_CAP = /min\(\d+(?:\.\d+)?px, calc\(var\(--u\) \* \d+(?:\.\d+)?\)(?:, \d+(?:\.\d+)?px)?\)/g

/**
 * A screen a player reads. `picture` names what the screen draws at the size of
 * the picture rather than of the reader: the ring of seats is the table, drawn
 * on a phone's screen, and its words are the table's words — a player following
 * a hand across the felt reads a number where it sits, not a caption. Everything
 * else on the screen is the reader's, and 13 is the largest it is drawn at.
 */
const reader: Record<string, { screen: ReactNode; picture?: string }> = {
  '01 home': {
    screen: createElement(Home, { busy: false, error: null, onContinue: noop, onJoin: noop }),
  },
  '01m me': {
    screen: createElement(Me, { stats: played, onCreate: noop, onJoin: noop, onStats: noop }),
  },
  '02 create': { screen: createElement(Create, { onCreate: noop, onHome: noop }) },
  '03 join': { screen: createElement(JoinScan, { onJoin: noop, onClose: noop }) },
  '04 wait': {
    screen: createElement(SeatWait, { state: { ...idle, phase: 'waiting' }, ...dealerMoves, onClose: noop }),
    picture: 'the ring of seats',
  },
  '04a seat select': {
    screen: createElement(SeatSelect, { state: idle, preferred: 2, error: null, onSit: noop, onLeave: noop }),
    picture: 'the ring of seats',
  },
  '09 showdown': { screen: createElement(Showdown, { state: shown, ...dealerMoves }) },
  '11 after game': {
    screen: createElement(AfterGame, { busy: false, error: null, onContinue: noop, onLater: noop }),
  },
  '12 stats': {
    screen: createElement(Stats, { stats: played, failed: false, onBack: noop, onRetry: noop }),
  },
  '12f stats failed': {
    screen: createElement(Stats, { stats: null, failed: true, onBack: noop, onRetry: noop }),
  },
  'room closed': { screen: createElement(RoomClosed, { onHome: noop }) },
}

/**
 * The parts those screens are made of, every one of which draws a word. Each is
 * wholly a reader's: a part drawn at the picture's size lives in `src/table` and
 * belongs to the table.
 */
const words: Record<string, ReactNode> = {
  'the hero card': createElement(TableCard, {
    hero: true,
    title: ja.home.join,
    top: 0,
    height: 184,
    onPress: noop,
  }),
  'the card under it': createElement(TableCard, {
    title: ja.home.open,
    trailing: ja.home.passkey,
    top: 0,
    height: 118,
    onPress: noop,
  }),
  'the install steps': createElement(ShareSheet, { onClose: noop }),
  'the passkey sheet': createElement(PasskeySheet, { onContinue: noop, onClose: noop }),
  'the code sheet': createElement(RoomCodeSheet, { code: '7QF2', shareable: true, onClose: noop }),
  'the room invite': createElement(RoomInvite, { code: '7QF2' }),
  'the button': createElement(Pill, { onPress: noop, children: ja.home.signIn }),
  'the way out': createElement(LeaveConfirm, { onLeave: noop, label: ja.leave.label }),
}

/** The part that only places the others, and draws no word of its own. */
const layout: Record<string, ReactNode> = {
  'the column': createElement(HomeColumn, {
    heights: [184],
    children: createElement(CardSlot, { height: 184, children: null }),
  }),
}

describe('one word’s size', () => {
  it('is its own px on a frame the design’s width, and on a wider one', () => {
    // 13 is the design's size and the largest the word is drawn at: a browser
    // window twice the phone's width is not a screen of twice the words.
    expect(t(13)).toBe('min(13px, calc(var(--u) * 13))')
    expect(capped(13, 1)).toBe(13)
    expect(capped(13, 2.3)).toBe(13)
  })

  it('is no larger than the room it is written in', () => {
    // A word between two places on the screen is as big as the room between them:
    // 90 px of room holds a 76 over a 1.05 line, and 60 of it holds 57.
    expect(fitText(76, 90)).toBe('min(76px, calc(var(--u) * 76), 85.71px)')
    expect(fitText(76, 60)).toBe('min(76px, calc(var(--u) * 76), 57.14px)')
    // The room is the third term, so the cap still decides wherever it is larger.
    expect(fitText(76, 0)).toBe('min(76px, calc(var(--u) * 76), 0px)')
  })

  it('is a share of a frame narrower than the design', () => {
    // 320 x 568 is a phone narrower than the design: one design px of it is 0.82
    // of a glass px, so a word of 13 is 10.7 and stays in the box it was drawn in.
    expect(capped(13, 320 / 390)).toBeCloseTo(10.67, 2)
    expect(capped(38, 0.5)).toBe(19)
  })
})

describe('the screens a player reads', () => {
  it('draws its own words at a size the frame cannot grow', () => {
    for (const [name, { screen, picture }] of Object.entries(reader)) {
      const words = declarations(draw(screen)).filter((declaration) => declaration.property === 'font-size')
      const capped = words.filter(({ value }) => {
        const cap = CAP.exec(value)
        // The cap and the share are one figure: the word is the design's size on a
        // frame at least the design's width, and the same share of a narrower one.
        return cap !== null && cap[1] === cap[2]
      })
      expect(capped.length, `${name} caps no word of its own`).toBeGreaterThan(0)
      for (const { value } of words) {
        if (CAP.test(value)) continue
        expect(picture, `${name}: font-size:${value}`).toBeDefined()
        expect(value, `${name}: font-size:${value}`).toMatch(SHARE)
      }
    }
  })

  it('leaves no length at a size the frame cannot take down', () => {
    // With the caps taken out, nothing is left in px: a gap, a padding and a line
    // box are lengths like a word's, and one left at 28 sits its line low in a box
    // that has shrunk under it. A border is a hairline and stays one.
    const drawn = [
      ...Object.entries(reader).map(([name, { screen }]) => [name, screen] as const),
      ...Object.entries(layout),
    ]
    for (const [name, screen] of drawn) {
      for (const { property, value } of declarations(draw(screen))) {
        if (!LENGTHS.test(property)) continue
        expect(value.replace(ANY_CAP, ''), `${name}: ${property}:${value}`).not.toMatch(/\dpx/)
      }
    }
  })
})

describe('the parts the reader’s screens are made of', () => {
  it('cap every word they draw', () => {
    for (const [name, part] of Object.entries(words)) {
      const words = declarations(draw(part)).filter((declaration) => declaration.property === 'font-size')
      expect(words.length, `${name} has no words`).toBeGreaterThan(0)
      for (const { value } of words) {
        const cap = CAP.exec(value)
        expect(cap, `${name}: font-size:${value}`).not.toBeNull()
        expect(cap?.[1], `${name}: font-size:${value}`).toBe(cap?.[2])
      }
    }
  })
})

describe('the dealer’s board and the table', () => {
  it('keep every word a share of the frame, never a cap', () => {
    // These two are read at the size of the picture whatever it is drawn at: a
    // card taken across the room, and the board the room is played on.
    const watched: Record<string, ReactNode> = {
      dealer: createElement(Dealer, {
        code: '7QF2',
        state: board,
        connection: 'open',
        error: null,
        onDeal: noop,
        onLeave: noop,
      }),
      table: createElement(Table, { state: shown, onAction: noop, ...dealerMoves }),
    }
    for (const [name, screen] of Object.entries(watched)) {
      const words = declarations(draw(screen)).filter((declaration) => declaration.property === 'font-size')
      expect(words.length, `${name} has no words`).toBeGreaterThan(0)
      for (const { value } of words) expect(value, `${name}: font-size:${value}`).toMatch(/^calc\(var\(--u\) \* [\d.]+\)$/)
    }
  })
})
