import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RaiseSheet } from './RaiseSheet'

/**
 * The sizes the sheet offers, as a player reads them: fractions of the pot, and
 * the amount it opens on (issue 199).
 */
const sheet = (track = { pot: 600, min: 100, max: 2000 }) =>
  renderToStaticMarkup(
    createElement(RaiseSheet, { track, onConfirm: () => undefined, onClose: () => undefined }),
  )

describe('the raise sheet', () => {
  it('labels the track in fractions of the pot, with an all-in at the right', () => {
    const markup = sheet()
    for (const label of ['1/3', '1/2', '1', '1.5', '2']) {
      expect(markup).toContain(`>${label}<`)
    }
    expect(markup).toContain('オールイン')
  })

  it('is let go by a swipe down from the strip over its handle', () => {
    // The strip is the gesture surface across the top of the sheet: the handle
    // is drawn inside it, and a 4px bar is not something a thumb can catch. The
    // sheet's own surface is the other one — the track drags sideways on it.
    expect(sheet()).toMatch(/class="gesture" style="position:absolute;left:0;right:0;top:0;height:[\d.]+px"/)
  })

  it('puts the table down, so a press outside it is a way out', () => {
    // The amount is the one thing being decided: the felt behind the sheet is
    // dimmed by a surface of its own, and a press on it is the same close as 戻る.
    expect(sheet()).toContain('aria-label="閉じる"')
  })

  it('opens on half the pot', () => {
    // 300 of a 600 pot: the amount is on the sheet, and the readout says where
    // it sits against the pot.
    const markup = sheet()
    expect(markup).toContain('>300<')
    expect(markup).toContain('基準 300・ポット比 0.5')
  })

  it('keeps all five marks where the table cannot pay the small ones', () => {
    // A raised preflop: half of 875 is under the smallest raise, so the sheet
    // opens on the smallest raise — and every size still has its mark.
    const markup = sheet({ pot: 875, min: 500, max: 1375 })
    for (const label of ['1/3', '1/2', '1', '1.5', '2']) {
      expect(markup).toContain(`>${label}<`)
    }
    expect(markup).toContain('>500<')
    expect(markup).toContain('基準 500・ポット比 0.6')
  })
})
