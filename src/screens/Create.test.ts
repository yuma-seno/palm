import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Create } from './Create'
import type { RoomMode } from '../game'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

const html = (initial?: RoomMode, busy = false, error: string | null = null) =>
  renderToStaticMarkup(
    createElement(Create, {
      onCreate: () => undefined,
      onHome: () => undefined,
      initial,
      busy,
      error,
    }),
  )

/** The card a word is written on: the button it sits inside, as markup. */
const card = (markup: string, title: string) => {
  const end = markup.indexOf(title)
  return markup.slice(markup.lastIndexOf('<button', end), end)
}

describe('the screen a room is made on', () => {
  it('asks how the room is run, and offers to make it, before there is a room', () => {
    // designs/142 §4: the one thing about a room that cannot be changed later is
    // asked before the room exists.
    const markup = html()
    // The design heads this screen with "room"; the app has called a room a table
    // since the wording refresh, and `copy.test.ts` holds that line.
    expect(markup).toContain(ja.home.open)
    expect(markup).toContain(ja.create.shape)
    expect(markup).toContain(ja.create.dealerless)
    expect(markup).toContain(ja.create.dealer)
    expect(markup).toContain(ja.create.submit)
  })

  it('opens on the room that needs nothing but the phones', () => {
    // The design recommends the phone-only room by putting it first; it is also
    // the one that works with a phone and nothing else in the room.
    const markup = html()
    expect(card(markup, ja.create.dealerless)).toContain('aria-pressed="true"')
    expect(card(markup, ja.create.dealer)).toContain('aria-pressed="false"')
  })

  it('says nothing about a dealer screen when the room has none', () => {
    // designs/142 §4, the acceptance criterion: a dealerless room has no board
    // screen, so a maker who picks it is never told to open one.
    const markup = html()
    expect(markup).toContain(ja.create.dealerlessNote)
    // The one mention of a screen is the other choice's own line.
    expect(markup.indexOf(ja.create.dealerNote)).toBeGreaterThan(markup.indexOf(ja.create.dealer))
  })

  it('names the screen this device will be when that one is chosen', () => {
    const markup = html('dealer')
    expect(card(markup, ja.create.dealer)).toContain('aria-pressed="true"')
    expect(markup).toContain(ja.create.dealerNote)
  })

  it('carries the way out to the top, whether or not a room came of it', () => {
    // The route this screen replaced offered a way out only once it had failed.
    // An app opened from the home screen has no browser back, so a person who
    // changes their mind has the same need as one whose room was refused.
    const back = `aria-label="${ja.common.backToTop}"`
    expect(html()).toContain(back)
    expect(html(undefined, false, ja.error.createRoom)).toContain(back)
  })

  it('says a room could not be made, and leaves the choice as it was', () => {
    const markup = html('dealer', false, ja.error.createRoom)
    expect(markup).toContain(ja.error.createRoom)
    expect(card(markup, ja.create.dealer)).toContain('aria-pressed="true"')
    expect(card(markup, ja.create.submit)).not.toContain('disabled')
  })

  it('says the room is being made rather than letting it be asked for twice', () => {
    const markup = html(undefined, true)
    expect(markup).toContain(ja.create.busy)
    expect(markup).not.toContain(`>${ja.create.submit}<`)
    expect(card(markup, ja.create.busy)).toContain('disabled')
  })
})

describe('the cards the way a room is run is chosen on', () => {
  it('are rows of one column, whatever shape the frame is', () => {
    // A card is sized from the frame's width and a place on a screen is a share of
    // its height, so cards placed by a share of the height grew into each other on
    // a frame squarer than the design's (issue #241). The two cards are one column
    // of the frame now, so the air between them is the design's at any shape.
    const markup = html()
    const column = markup.lastIndexOf('<div', markup.indexOf(ja.create.dealerless))
    const opened = markup.slice(column, markup.indexOf('>', column))
    expect(opened).toContain('flex-direction:column')
    expect(opened).toContain('gap:calc(var(--u) * 12)')
    expect(markup.slice(column)).toContain(ja.create.dealer)
    // Each card is a row of that column rather than a place on the screen.
    expect(card(markup, ja.create.dealerless)).toContain('position:relative')
    expect(card(markup, ja.create.dealer)).toContain('position:relative')
  })
})
