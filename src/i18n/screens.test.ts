import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import i18next from 'i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { TableState } from '../game'
import type { PlayerStats } from '../../game/stats'
import { Home } from '../screens/Home'
import { Showdown } from '../screens/Showdown'
import { Stats } from '../screens/Stats'
import { Table } from '../screens/Table'
import { en, type Translation } from './locales/en'
import { ja } from './locales/ja'
import { speak } from './testing'

/**
 * The four screens a person reads most, drawn in English and in Japanese.
 *
 * What this holds is that the words come from the dictionary rather than from
 * the screen: the same screen, drawn twice with nothing but the language
 * changed, says what that language's dictionary says — and says something else
 * when the dictionary says something else (issue #301).
 */

const noop = () => undefined

// The home screen carries the install bar, which reads a browser a test does not
// have: the minimum it needs to answer "not installed, nothing to prompt".
beforeAll(() => {
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  })
  vi.stubGlobal('navigator', { userAgent: 'test', maxTouchPoints: 0, standalone: false })
})

/** The table a hand starts on: the state the room sends once the blinds are posted. */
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

/** The same table once the turn has come round to this seat. */
const myTurn: TableState = { ...dealt, isTurn: true, toAct: 3 }

/** The same table a hand later, with the hands turned up and a result read. */
const ended: TableState = {
  ...dealt,
  phase: 'showdown',
  hand: 4,
  hasDealer: true,
  community: [
    { rank: 12, suit: 's' },
    { rank: 9, suit: 'h' },
    { rank: 3, suit: 'h' },
  ],
  bet: 0,
  pot: 0,
  currentBet: 0,
  toAct: null,
  handCategory: null,
  wentToShowdown: true,
  delta: 375,
  won: 615,
}

/** 128 hands with a sample in every rate — the screen the design draws. */
const played: PlayerStats = {
  hands: 128,
  vpip: { numerator: 31, denominator: 128 },
  pfr: { numerator: 25, denominator: 128 },
  ats: { numerator: 14, denominator: 38 },
  threeBet: { numerator: 6, denominator: 84 },
  wtsd: { numerator: 22, denominator: 84 },
  wsd: { numerator: 12, denominator: 22 },
  wwsf: { numerator: 26, denominator: 84 },
  folds: {
    flop: { numerator: 12, denominator: 84 },
    turn: { numerator: 6, denominator: 61 },
    river: { numerator: 3, denominator: 44 },
  },
  aggression: { numerator: 96, denominator: 180 },
  won: { numerator: 46, denominator: 128 },
}

/** Each screen, drawn as it stands — nothing but the language differs. */
const SCREENS = {
  home: () =>
    renderToStaticMarkup(
      createElement(Home, { busy: false, error: null, onContinue: noop, onJoin: noop }),
    ),
  table: () =>
    renderToStaticMarkup(
      createElement(Table, {
        state: myTurn,
        onAction: noop,
        onAway: noop,
        onMove: noop,
        onDealerMove: noop,
        onRevive: noop,
        onLeave: noop,
      }),
    ),
  showdown: () =>
    renderToStaticMarkup(
      createElement(Showdown, {
        state: ended,
        onDealerMove: noop,
        onShowdown: noop,
        onLeave: noop,
        onAway: noop,
        onRevive: noop,
      }),
    ),
  stats: () =>
    renderToStaticMarkup(
      createElement(Stats, { stats: played, failed: false, onBack: noop, onRetry: noop }),
    ),
} as const

/** What each screen has to say, read out of the dictionary the test is drawing in. */
const WORDS: Record<keyof typeof SCREENS, (words: Translation) => string[]> = {
  home: (words) => [words.home.open, words.home.join, words.home.passkey],
  table: (words) => [words.table.pot, words.table.check, words.table.yourTurn],
  showdown: (words) => [
    words.leave.label,
    words.table.stackLabel,
    i18next.t('seat.number', { seat: 4 }),
  ],
  stats: (words) => [words.stats.title, words.stats.folds, words.stats.aggression],
}

for (const [language, words] of [
  ['en', en],
  ['ja', ja],
] as const) {
  describe(`a screen drawn in ${language}`, () => {
    for (const name of Object.keys(SCREENS) as (keyof typeof SCREENS)[]) {
      it(`says the ${name} screen's words out of the ${language} dictionary`, async () => {
        await speak(language)
        const markup = SCREENS[name]()
        for (const phrase of WORDS[name](words)) expect(markup).toContain(phrase)
      })
    }
  })
}

/** Every screen, drawn in one language. */
async function drawn(language: 'en' | 'ja'): Promise<Record<string, string>> {
  await speak(language)
  const names = Object.keys(SCREENS) as (keyof typeof SCREENS)[]
  return Object.fromEntries(names.map((name) => [name, SCREENS[name]()]))
}

describe('the same screen in both languages', () => {
  it('says something different once the dictionary does', async () => {
    // The words above are only the dictionary's if the two languages disagree: a
    // screen that carried them itself would draw the same markup in both.
    const english = await drawn('en')
    const japanese = await drawn('ja')
    for (const name of Object.keys(SCREENS)) expect(english[name]).not.toBe(japanese[name])
  })
})
