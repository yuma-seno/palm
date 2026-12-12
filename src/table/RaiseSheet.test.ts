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
