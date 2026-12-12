import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { CardMark } from '../ui/Card'
import { Home } from './Home'
import { Me } from './Me'

// The column and the install bar read the browser's own install state through
// `useSyncExternalStore`, which has no server snapshot and so cannot be rendered
// here. Neither is part of the header, so both are reduced to what they wrap.
vi.mock('../ui/HomeColumn', async () => {
  const { createElement, Fragment } = await import('react')
  const pass = ({ children }: { children?: ReactNode }) => createElement(Fragment, null, children)
  return { HomeColumn: pass, CardSlot: pass }
})
vi.mock('../ui/Install', () => ({ InstallBar: () => null, INSTALL_BAR_H: 68 }))

const noop = () => {}

/** The opening tag of the element that starts at `index`. */
function tagAt(markup: string, index: number): string {
  return markup.slice(index, markup.indexOf('>', index) + 1)
}

/** An opening tag's inline style, as the declarations React wrote. */
function styleOf(tag: string): Record<string, string> {
  const inline = /style="([^"]*)"/.exec(tag)?.[1] ?? ''
  return Object.fromEntries(
    inline
      .split(';')
      .filter(Boolean)
      .map((declaration) => declaration.split(':') as [string, string]),
  )
}

const MARK = renderToStaticMarkup(createElement(CardMark, { size: 27 }))

/**
 * Both home screens draw the same header: the mark, the wordmark, and — on 01 —
 * the way in. The wordmark used to be placed at a `top` of its own, measured
 * against the mark's box, so the two centres could drift apart without anything
 * failing. It is now a child of the row the mark fills, and the two centres are
 * one number by construction; the browser is where that shows (designs/111 was
 * checked against a 390x844 render), and what is pinned here is what the browser
 * is given.
 */
describe.each([
  ['01', renderToStaticMarkup(createElement(Home, {
    busy: false,
    error: null,
    onContinue: noop,
    onJoin: noop,
  }))],
  ['01m', renderToStaticMarkup(createElement(Me, {
    stats: null,
    onCreate: noop,
    onJoin: noop,
    onStats: noop,
  }))],
])('the header of %s', (_screen, markup) => {
  const mark = markup.indexOf(MARK)

  it('puts the mark and the wordmark in one row, 27 tall like the mark', () => {
    expect(mark).toBeGreaterThan(-1)
    const row = styleOf(tagAt(markup, markup.lastIndexOf('<div', mark)))
    expect(row).toMatchObject({
      position: 'absolute',
      left: '24px',
      top: '40px',
      height: '27px',
      display: 'flex',
      'align-items': 'center',
      // 24 + 27 + 33 = 84, the x design 01 draws the wordmark at.
      gap: '33px',
    })
  })

  it('gives the wordmark no height of its own', () => {
    expect(markup.slice(mark + MARK.length)).toMatch(
      /^<div style="font-size:13px;font-weight:700;line-height:1;letter-spacing:0\.22em">PALM POKER<\/div><\/div>/,
    )
  })
})
