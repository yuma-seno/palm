import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { openPasskeyHelp, PasskeySheet } from './PasskeySheet'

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

  it('is let go by a swipe down from the strip over its handle', () => {
    // The strip is the gesture surface across the top of the sheet: the handle
    // is drawn inside it, and a 4px bar is not something a thumb can catch.
    expect(markup).toMatch(/class="gesture" style="position:absolute;left:0;right:0;top:0;height:[\d.]+px"/)
  })
})

/**
 * The design's row between the words and the button: パスキーとは ›. It is not a
 * way on — it leaves the app for Google's own account of what a passkey is, so
 * that the sheet carries no description of its own to keep true.
 */
describe('the row that explains what a passkey is', () => {
  it('is a row of the sheet, with the design\'s mark at its right', () => {
    expect(markup).toContain('パスキーとは')
    expect(markup).toMatch(/パスキーとは\s*<span aria-hidden="true"[^>]*>\s*›\s*<\/span>/)
  })

  it('says, under it, that the press leaves for Google\'s page', () => {
    expect(markup).toContain('ブラウザで Google 安全センターを開きます')
  })

  it('reads the line under it as its own description', () => {
    // The caption is outside the button, so a screen reader would otherwise say
    // only `パスキーとは` and leave out where the press goes.
    const caption = /aria-describedby="([^"]+)"/.exec(markup)?.[1]
    expect(caption).toBeDefined()
    expect(markup).toContain(`id="${caption}"`)
  })

  it('opens Google\'s page in a tab of the browser\'s own', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })
    try {
      openPasskeyHelp()
    } finally {
      vi.unstubAllGlobals()
    }
    expect(open).toHaveBeenCalledWith(
      'https://safety.google/intl/ja_ALL/safety/authentication/passkey/',
      '_blank',
      'noopener,noreferrer',
    )
  })
})
