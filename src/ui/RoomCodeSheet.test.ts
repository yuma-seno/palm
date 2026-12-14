import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { RoomCodeSheet } from './RoomCodeSheet'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

const noop = () => undefined

const sheet = (shareable?: boolean) =>
  renderToStaticMarkup(createElement(RoomCodeSheet, { code: '7QF2', onClose: noop, shareable }))

/** The button a word is written on: its opening tag and what it holds. */
const button = (markup: string, label: string) => {
  const at = markup.indexOf(`>${label}</button>`)
  return markup.slice(markup.lastIndexOf('<button', at), at)
}

// The address is the browser's, and a screen written out as markup has no
// browser: this is the origin a phone would open the room on. The drag that
// closes the sheet arrives as its own module and listens on the window until it
// has — which is after the last test here — so the stand-in stays for the file
// and takes the listeners nothing fires on.
beforeAll(() => {
  vi.stubGlobal('window', {
    location: { origin: 'https://palm.test' },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })
})

/**
 * Calling a friend in — what the room's four characters open (designs/144). A dealerless
 * room has no screen that draws its QR, so the sheet is the only place a friend
 * arriving late is handed one.
 */
describe('the sheet behind the room code', () => {
  it('puts the code and the address a friend needs on it', () => {
    const markup = sheet()
    expect(markup).toContain(ja.invite.title)
    expect(markup).toContain('7QF2')
    // The whole address is what gets copied; what is read drops the scheme, the
    // way the address bar does.
    expect(markup).toContain('palm.test/r/7QF2')
    expect(markup).not.toContain('https://')
  })

  it('is a sheet from the foot of the screen, and can be closed', () => {
    const markup = sheet()
    expect(markup).toMatch(new RegExp(`role="dialog" aria-modal="true" aria-label="${ja.invite.title}"`))
    expect(markup).toContain(`aria-label="${ja.common.close}"`)
    expect(button(markup, ja.common.close)).toContain('height:calc(var(--u) * 44)')
  })

  it('is let go by a swipe down from the strip over its handle', () => {
    // The strip is the gesture surface across the top of the sheet: the handle
    // is drawn inside it, and a 4px bar is not something a thumb can catch.
    expect(sheet()).toMatch(/class="gesture" style="position:absolute;left:0;right:0;top:0;height:[\d.]+px"/)
  })

  it('copies on the paper where there is no share sheet to hand the link to', () => {
    // Node has no `navigator.share`, which is the same position a desktop browser
    // is in: with only one way to pass the link on, it takes the paper.
    const markup = sheet()
    expect(markup).not.toContain(ja.invite.share)
    expect(button(markup, ja.invite.copy)).toContain('background:var(--fg)')
  })

  it('offers the platform sheet first and the copy under it where it can', () => {
    const markup = sheet(true)
    expect(button(markup, ja.invite.share)).toContain('background:var(--fg)')
    expect(button(markup, ja.invite.copy)).toContain('background:var(--bg-700)')
    // The copy is not the answer to a failed share: both are there at once, and
    // the one that is not pressed does not change.
    expect(markup).not.toContain(ja.invite.copied)
  })
})
