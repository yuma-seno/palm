import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Create } from './Create'
import type { RoomMode } from '../game'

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
    // The design heads this screen with ルーム; the app has called a room a 卓
    // since the wording refresh, and `copy.test.ts` holds that line.
    expect(markup).toContain('卓を開く')
    expect(markup).toContain('卓のかたち')
    expect(markup).toContain('ディーラーなしで遊ぶ')
    expect(markup).toContain('ディーラー端末を使う')
    expect(markup).toContain('卓を作る')
  })

  it('opens on the room that needs nothing but the phones', () => {
    // The design recommends the phone-only room by putting it first; it is also
    // the one that works with a phone and nothing else in the room.
    const markup = html()
    expect(card(markup, 'ディーラーなしで遊ぶ')).toContain('aria-pressed="true"')
    expect(card(markup, 'ディーラー端末を使う')).toContain('aria-pressed="false"')
  })

  it('says nothing about a dealer screen when the room has none', () => {
    // designs/142 §4, the acceptance criterion: a dealerless room has no board
    // screen, so a maker who picks it is never told to open one.
    const markup = html()
    expect(markup).toContain('ボードは全員のスマホに出ます')
    // The one mention of a screen is the other choice's own line.
    expect(markup.indexOf('この端末')).toBeGreaterThan(markup.indexOf('ディーラー端末を使う'))
  })

  it('names the screen this device will be when that one is chosen', () => {
    const markup = html('dealer')
    expect(card(markup, 'ディーラー端末を使う')).toContain('aria-pressed="true"')
    expect(markup).toContain('この端末がボードになります')
    expect(markup).not.toContain('自動で進みます')
  })

  it('leaves the room under the cards empty of a sentence about the choice', () => {
    // The line under the choices restated the line each choice already carries,
    // which is the kind of label issue #249 went looking for and took out.
    expect(html()).not.toContain('配る・めくるは自動で進みます。')
    expect(html('dealer')).not.toContain('作ったあと')
  })

  it('carries the way out to the top, whether or not a room came of it', () => {
    // The route this screen replaced offered a way out only once it had failed.
    // An app opened from the home screen has no browser back, so a person who
    // changes their mind has the same need as one whose room was refused.
    expect(html()).toContain('aria-label="トップへ戻る"')
    expect(html(undefined, false, '卓を開けませんでした')).toContain('aria-label="トップへ戻る"')
  })

  it('says a room could not be made, and leaves the choice as it was', () => {
    const markup = html('dealer', false, '卓を開けませんでした')
    expect(markup).toContain('卓を開けませんでした')
    expect(card(markup, 'ディーラー端末を使う')).toContain('aria-pressed="true"')
    expect(card(markup, '卓を作る')).not.toContain('disabled')
  })

  it('says the room is being made rather than letting it be asked for twice', () => {
    const markup = html(undefined, true)
    expect(markup).toContain('卓を作っています…')
    expect(markup).not.toContain('>卓を作る<')
    expect(card(markup, '卓を作っています…')).toContain('disabled')
  })
})

describe('the cards the way a room is run is chosen on', () => {
  it('are rows of one column, whatever shape the frame is', () => {
    // A card is sized from the frame's width and a place on a screen is a share of
    // its height, so cards placed by a share of the height grew into each other on
    // a frame squarer than the design's (issue #241). The two cards are one column
    // of the frame now, so the air between them is the design's at any shape.
    const markup = html()
    const column = markup.lastIndexOf('<div', markup.indexOf('ディーラーなしで遊ぶ'))
    const opened = markup.slice(column, markup.indexOf('>', column))
    expect(opened).toContain('flex-direction:column')
    expect(opened).toContain('gap:calc(var(--u) * 12)')
    expect(markup.slice(column)).toContain('ディーラー端末を使う')
    // Each card is a row of that column rather than a place on the screen.
    expect(card(markup, 'ディーラーなしで遊ぶ')).toContain('position:relative')
    expect(card(markup, 'ディーラー端末を使う')).toContain('position:relative')
  })
})
