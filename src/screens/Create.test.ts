import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Create } from './Create'
import type { RoomMode } from '../game'

const html = (initial?: RoomMode, busy = false) =>
  renderToStaticMarkup(
    createElement(Create, {
      onCreate: () => undefined,
      initial,
      busy,
      error: null,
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
    expect(markup).toContain('ディーラー画面はありません。')
    expect(markup).toContain('配る・めくるは自動で進みます。')
    expect(markup).not.toContain('ディーラー画面になります')
  })

  it('names the screen this device will be when that one is chosen', () => {
    const markup = html('dealer')
    expect(card(markup, 'ディーラー端末を使う')).toContain('aria-pressed="true"')
    expect(markup).toContain('この端末がディーラー画面になります。')
    expect(markup).toContain('作ったあと、この端末で開きます。')
    expect(markup).not.toContain('ディーラー画面はありません')
  })

  it('says the room is being made rather than letting it be asked for twice', () => {
    const markup = html(undefined, true)
    expect(markup).toContain('卓を作っています…')
    expect(markup).not.toContain('>卓を作る<')
    expect(card(markup, '卓を作っています…')).toContain('disabled')
  })
})
