import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { openPasskeyHelp, PasskeySheet } from './PasskeySheet'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

const noop = () => {}
const markup = renderToStaticMarkup(createElement(PasskeySheet, { onContinue: noop, onClose: noop }))

/**
 * What opening a table answers with before this device holds a passkey (designs/111,
 * palm-home-passkey). The screen used to answer with a line of small print that
 * named the requirement and nothing else; the words here are the mock-up's, and
 * they are what a reviewer compares the sheet against, so they are pinned rather
 * than left to the browser check.
 */
describe('the sheet that explains a passkey', () => {
  it('says what opening a table needs, in the design\'s words', () => {
    expect(markup).toContain(ja.passkey.title)
    expect(markup).toContain(ja.passkey.body)
    expect(markup).toContain(ja.passkey.bodyNext)
  })

  it('offers the passkey as the way on and a way out', () => {
    expect(markup).toContain(ja.passkey.continue)
    expect(markup).toContain(ja.common.later)
  })

  it('is a sheet from the foot of the screen, over a dimmed one', () => {
    // The dialog is the sheet: the dim it rises over is its sibling, and the
    // backdrop closes it, so a press outside is the same close as later.
    expect(markup).toMatch(new RegExp(`role="dialog" aria-modal="true" aria-label="${ja.passkey.title}"`))
    expect(markup).toContain(`aria-label="${ja.common.close}"`)
  })

  it('is let go by a swipe down from the strip over its handle', () => {
    // The strip is the gesture surface across the top of the sheet: the handle
    // is drawn inside it, and a 4px bar is not something a thumb can catch.
    expect(markup).toMatch(/class="gesture" style="position:absolute;left:0;right:0;top:0;height:[\d.]+px"/)
  })
})

/**
 * The design's row between the words and the button: "what a passkey is" ›. It is not a
 * way on — it leaves the app for Google's own account of what a passkey is, so
 * that the sheet carries no description of its own to keep true.
 */
describe('the row that explains what a passkey is', () => {
  it('is a row of the sheet, with the design\'s mark at its right', () => {
    expect(markup).toContain(ja.passkey.what)
    expect(markup).toMatch(new RegExp(`${ja.passkey.what}\\s*<span aria-hidden="true"[^>]*>\\s*›\\s*<\\/span>`))
  })

  it('says, under it, that the press leaves for Google\'s page', () => {
    expect(markup).toContain(ja.passkey.help)
  })

  it('reads the line under it as its own description', () => {
    // The caption is outside the button, so a screen reader would otherwise say
    // only the row's own word and leave out where the press goes.
    const caption = /aria-describedby="([^"]+)"/.exec(markup)?.[1]
    expect(caption).toBeDefined()
    expect(markup).toContain(`id="${caption}"`)
  })

  it('opens Google\'s page in a tab of the browser\'s own, in the reader\'s language', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })
    try {
      // The sheet is spoken in Japanese here, and the page follows the app's
      // language: Japanese gets Google's own Japanese page, and a language
      // Google does not serve falls to the English one.
      openPasskeyHelp('ja')
      openPasskeyHelp('ko')
      openPasskeyHelp('en-GB')
      openPasskeyHelp('fr-FR')
    } finally {
      vi.unstubAllGlobals()
    }
    const JA = 'https://safety.google/intl/ja_ALL/safety/authentication/passkey/'
    const EN = 'https://safety.google/intl/en_ALL/safety/authentication/passkey/'
    expect(open).toHaveBeenCalledWith(JA, '_blank', 'noopener,noreferrer')
    expect(open).toHaveBeenNthCalledWith(2, EN, '_blank', 'noopener,noreferrer')
    expect(open).toHaveBeenNthCalledWith(3, EN, '_blank', 'noopener,noreferrer')
    expect(open).toHaveBeenNthCalledWith(4, EN, '_blank', 'noopener,noreferrer')
  })
})
