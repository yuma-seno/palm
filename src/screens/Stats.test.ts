import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PlayerStats } from '../../game/stats'
import { Stats, type Metric } from './Stats'
import { en } from '../i18n/locales/en'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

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

const noop = () => undefined

const markup = renderToStaticMarkup(
  createElement(Stats, { stats: played, failed: false, onBack: noop, onRetry: noop }),
)

/**
 * Every opening tag that carries an inline style, as React wrote it — whatever
 * other attributes come before the style, so a button or a classed div is not
 * quietly left out of what these tests look at.
 */
function styled(markup: string): Record<string, string>[] {
  return [...markup.matchAll(/<(\w+)[^>]*\sstyle="([^"]*)"/g)].map((match) => ({
    tag: match[1],
    ...Object.fromEntries(
      match[2]
        .split(';')
        .filter(Boolean)
        .map((declaration) => declaration.split(':') as [string, string]),
    ),
  }))
}

/**
 * A length as the design px it is drawn from. Every size on the screen is a
 * multiple of the frame's own design px (`u()` in ui/design.ts), and a screen
 * rendered with no glass round it is drawn at one design px to the px — so the
 * figures below are the ones the mock-up drew.
 */
function designPx(length: string | undefined): number | undefined {
  if (length === undefined) return undefined
  return Number(/\*\s*(-?[\d.]+)\)/.exec(length)?.[1] ?? /^-?[\d.]+/.exec(length)?.[0])
}

const parts = styled(markup)
/** The one part that matches, or nothing: a part that is not there fails below. */
const find = (style: (part: Record<string, string>) => boolean) => parts.find(style) ?? {}

/**
 * How palm-stats is drawn: three cards of fixed height in one column, the column
 * in flow under the title. Each card used to take its own absolute y, a share of
 * a screen 844 tall, while keeping its height — so from about 806 the fold card
 * landed on the six rows, and by 667 the last row was under it. A layout engine
 * is what measures the result (390x844 and 375x667 are measured in the pull
 * request); what is pinned here is the structure that produced it, so a card
 * going back to a proportional y fails in this suite rather than only in a
 * rendering nobody repeats.
 */
describe('the column the statistics cards stack in', () => {
  it('lays them under the title in flow, and scrolls what does not fit', () => {
    const column = find((part) => part['overflow-y'] === 'auto')
    expect(column).toMatchObject({
      position: 'absolute',
      inset: '0',
      display: 'flex',
      'flex-direction': 'column',
    })
    // The design's own air: the first card at 96, 16 between the cards, and 72
    // under the fold card — which at 844 is the whole screen.
    expect(designPx(column['padding-top'])).toBe(96)
    expect(designPx(column.gap)).toBe(16)
    expect(designPx(column['padding-bottom'])).toBe(72)
    // The title's box ends at 84, and the column is clipped there so a card
    // never travels through the word on a screen short enough to scroll.
    expect(column['clip-path']).toBe('inset(calc(var(--u) * 84) 0 0 0)')
  })

  it('gives each card its own height and lets the column squeeze none of them', () => {
    const cards = parts.filter((part) => part['flex-shrink'] === '0')
    // The ring row takes the height of the three cards in it; the other two are
    // the design's fixed heights.
    expect(cards.map((card) => designPx(card.height))).toEqual([undefined, 344, 156])
    for (const card of cards) {
      expect(card.top).toBeUndefined()
      expect(card.position).not.toBe('absolute')
    }
  })

  it('places no card at a share of the screen height', () => {
    const proportional = parts
      .filter((part) => part.top !== undefined && part.top.startsWith('calc(100%'))
      .map((part) => part.top)
    // Only the word and the hand count beside it, both inside the 84 the column
    // is clipped at. The cards' own y — 96, 256 and 616 — is the column's now,
    // and that is what keeps them apart on a screen shorter than the design.
    expect(proportional).toEqual(['calc(100% / 844 * 40)', 'calc(100% / 844 * 59)'])
  })
})

/**
 * The way back comes first in the tree, and so first in the tab order and the
 * reading order. It was drawn after the column once, to keep the word above a
 * card on a screen short enough to scroll — the column's clip-path is what
 * keeps it clear, and drawing it later cost the one control that leaves the
 * screen its place at the head of both orders.
 */
describe('the title, which is also the way back', () => {
  it('is the first button in the screen, before the column', () => {
    const first = /<button\b[^>]*>([\s\S]*?)<\/button>/.exec(markup)
    expect(first?.[1]).toBe(ja.me.stats)
  })
})

/**
 * The sheet an i opens. Every number on this screen carries one, and the sheet is
 * read as the name of the number it explains — so the heading has to be the word
 * the row says, not the key the row was looked up by.
 */
describe('the sheet an i opens', () => {
  const opened = (metric: Metric) =>
    renderToStaticMarkup(
      createElement(Stats, {
        stats: played,
        failed: false,
        onBack: noop,
        onRetry: noop,
        defaultOpen: metric,
      }),
    )

  for (const [language, words] of [
    ['en', en],
    ['ja', ja],
  ] as const) {
    it(`carries the name, the definition and the band in ${language}`, async () => {
      await speak(language)
      const markup = opened('vpip')
      expect(markup).toContain(`aria-label="${words.stats.vpip}"`)
      expect(markup).toContain(words.stats.def.vpip)
      expect(markup).toContain(words.stats.ideal.vpip)
    })

    it(`names the folds card the way the card names itself, in ${language}`, async () => {
      await speak(language)
      const markup = opened('folds')
      expect(markup).toContain(`aria-label="${words.stats.folds}"`)
      expect(markup).toContain(words.stats.def.folds)
    })
  }

  it('is headed by the row’s word on every metric, not by the key it was found by', async () => {
    await speak('ja')
    const metrics = [
      'vpip',
      'pfr',
      'won',
      'ats',
      'threeBet',
      'wtsd',
      'wsd',
      'wwsf',
      'folds',
      'aggression',
    ] as const
    for (const metric of metrics) {
      expect(opened(metric)).toContain(`aria-label="${ja.stats[metric]}"`)
    }
  })
})
