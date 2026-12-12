import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { RoomCode } from './RoomCode'

const html = (open = false) => renderToStaticMarkup(createElement(RoomCode, { code: '7QF2', open }))

// The sheet is opened with the room's address on it, and a markup render has no
// browser to take the origin from. The drag that closes the sheet arrives as its
// own module and listens on the window until it has — after the last test here —
// so the stand-in stays for the file and takes the listeners nothing fires on.
beforeAll(() => {
  vi.stubGlobal('window', {
    location: { origin: 'https://palm.test' },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })
})

/**
 * The room's four characters where a room has no dealer screen (designs/144 §2):
 * the type is untouched and the press has no mark, so what is here is the target
 * around it and the sheet it opens.
 */
describe('the room code', () => {
  it('is pressable, and says what pressing it does', () => {
    const markup = html()
    expect(markup).toContain('aria-label="部屋コード 7QF2 の QR を出す"')
    expect(markup).toContain('letter-spacing:0.06em')
  })

  it('grows the target past the type rather than the row it sits on', () => {
    // The top row is a baseline-aligned flex row, so a button that carried a
    // height of its own would move every word on it. What is hit is an empty
    // child, 13 and 8 past the type on each side.
    const markup = html()
    expect(markup).toContain('position:absolute;inset:calc(var(--u) * -13) calc(var(--u) * -8)')
    expect(markup).not.toContain('min-height')
  })

  it('opens the sheet with the code on it, and nothing until it is pressed', () => {
    expect(html()).not.toContain('友達を呼ぶ')
    expect(html(true)).toContain('友達を呼ぶ')
  })
})
