import i18next from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RaiseSheet } from './RaiseSheet'
import type { RaiseTrack } from './raise'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

/**
 * The sizes the sheet offers, as a player reads them: fractions of the pot on a
 * bet, multiples of the size to match on a raise, and the amount it opens on
 * (issues 199, 235).
 */
const sheet = (track: RaiseTrack) =>
  renderToStaticMarkup(
    createElement(RaiseSheet, { track, onConfirm: () => undefined, onClose: () => undefined }),
  )

/** Nothing to call: a pot of 600, the smallest bet 100, a stack of 2,000. */
const bet: RaiseTrack = { kind: 'bet', basis: 600, min: 100, max: 2000 }

/** 500 to match, a raise to 1,000, and a stack that reaches 3,000. */
const raise: RaiseTrack = { kind: 'raise', basis: 500, min: 1000, max: 3000 }

describe('the raise sheet', () => {
  it('labels a bet in fractions of the pot, with an all-in at the right', () => {
    const markup = sheet(bet)
    for (const label of ['1/3', '1/2', '1', '1.5', '2']) {
      expect(markup).toContain(`>${label}<`)
    }
    expect(markup).toContain(ja.table.allIn)
    // The left end of a bet's track is the smallest bet, which no fraction
    // spells: it carries no label there.
    expect(markup).not.toContain('>min<')
  })

  it('is let go by a swipe down from the strip over its handle', () => {
    // The strip is the gesture surface across the top of the sheet, and the bar
    // drawn over it answers nothing: a 4px bar that took the press would be a
    // hole in the middle of the handle. The sheet's own surface is the other
    // gesture surface — the track drags sideways on it.
    const markup = sheet(bet)
    expect(markup).toMatch(/class="gesture" style="position:absolute;left:0;right:0;top:0;height:[\d.]+px"/)
    expect(markup).toContain('pointer-events:none')
  })

  it('puts the table down, so a press outside it is a way out', () => {
    // The amount is the one thing being decided: the felt behind the sheet is
    // dimmed by a surface of its own, and a press on it is the same close as the back button.
    expect(sheet(bet)).toContain(`aria-label="${ja.common.close}"`)
  })

  it('opens a bet on half the pot, and calls it a bet', () => {
    // 300 of a 600 pot: the amount is on the sheet, the readout says where it
    // sits against the pot, and the button names what confirming it does.
    const markup = sheet(bet)
    expect(markup).toContain('>300<')
    expect(markup).toContain(
      i18next.t('raise.sizing', { amount: '300', basis: ja.table.pot, multiple: '0.5' }),
    )
    expect(markup).toContain(`>${ja.table.bet}<`)
  })

  it('labels a raise in multiples of the size to match, from the smallest raise', () => {
    const markup = sheet(raise)
    for (const label of ['min', '2', '3', '4', '5']) {
      expect(markup).toContain(`>${label}<`)
    }
    expect(markup).toContain(ja.table.allIn)
  })

  it('opens a raise on three times the size, and calls it a raise', () => {
    // Three times the 500 to match, not three times the pot: the readout names
    // the size it is read against so the two bars cannot be confused.
    const markup = sheet(raise)
    expect(markup).toContain('>1,500<')
    expect(markup).toContain(
      i18next.t('raise.sizing', { amount: '1,500', basis: ja.raise.size, multiple: '3' }),
    )
    expect(markup).toContain(`>${ja.table.raise}<`)
  })

  it('keeps all five marks where the table cannot pay the small ones', () => {
    // A raised preflop: half of 875 is under the smallest bet, so the sheet
    // opens on the smallest bet — and every size still has its mark.
    const markup = sheet({ ...bet, basis: 875, min: 500, max: 1375 })
    for (const label of ['1/3', '1/2', '1', '1.5', '2']) {
      expect(markup).toContain(`>${label}<`)
    }
    expect(markup).toContain('>500<')
    expect(markup).toContain(
      i18next.t('raise.sizing', { amount: '500', basis: ja.table.pot, multiple: '0.6' }),
    )
  })

  it('opens a raise on the stack where three times the size is more than it', () => {
    // 500 to match and a stack of 1,200: the reference is 1,500, which the
    // table cannot pay, so the sheet opens on the all-in and reads the amount
    // against the 500 it would have raised.
    const markup = sheet({ ...raise, max: 1200 })
    expect(markup).toContain(
      i18next.t('raise.sizing', { amount: '1,200', basis: ja.raise.size, multiple: '2.4' }),
    )
    expect(markup).toContain(ja.table.allIn)
  })
})
