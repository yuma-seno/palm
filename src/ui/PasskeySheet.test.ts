import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PasskeySheet } from './PasskeySheet'

const noop = () => {}
const markup = renderToStaticMarkup(createElement(PasskeySheet, { onContinue: noop, onClose: noop }))

/**
 * What 卓を開く answers with before this device holds a passkey (designs/111,
 * palm-home-passkey). The screen used to answer with a line of small print that
 * named the requirement and nothing else; the words here are the mock-up's, and
 * they are what a reviewer compares the sheet against, so they are pinned rather
 * than left to the browser check.
 */
describe('the sheet that explains a passkey', () => {
  it('says what opening a table needs, in the design\'s words', () => {
    expect(markup).toContain('卓を開くには')
    expect(markup).toContain('この端末にパスキーを作ります。')
    expect(markup).toContain('友達は QR を読み取るだけで入れます。')
  })

  it('offers the passkey as the way on and a way out', () => {
    expect(markup).toContain('パスキーで続ける')
    expect(markup).toContain('あとで')
  })

  it('is a sheet from the foot of the screen, over a dimmed one', () => {
    // The dialog is the sheet: the dim it rises over is its sibling, and the
    // backdrop closes it, so a press outside is the same close as あとで.
    expect(markup).toMatch(/role="dialog" aria-modal="true" aria-label="卓を開くには"/)
    expect(markup).toContain('aria-label="閉じる"')
  })
})
