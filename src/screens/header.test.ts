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

/**
 * A length as the design px it is drawn from. Every size on a screen is a
 * multiple of the frame's own design px (`u()`, and `t()` for a word, in
 * ui/design.ts), and a screen rendered with no glass round it is drawn at one
 * design px to the px: the numbers below read the design's own figures out of
 * `calc(var(--u) * 33)`, which is the 33 the mock-up drew.
 */
function designPx(length: string): number {
  const multiple = /\*\s*(-?[\d.]+)\)/.exec(length)
  const fixed = /^(?:min\()?(-?[\d.]+)px/.exec(length)
  return Number(multiple?.[1] ?? fixed?.[1])
}

/**
 * How many divs are open at `index`. Two elements at the same depth with nothing
 * between them are children of the same row.
 */
function divsOpenAt(markup: string, index: number): number {
  const head = markup.slice(0, index)
  return (head.match(/<div\b/g)?.length ?? 0) - (head.match(/<\/div>/g)?.length ?? 0)
}

const MARK = renderToStaticMarkup(createElement(CardMark, { size: 27 }))

const home = renderToStaticMarkup(
  createElement(Home, { busy: false, error: null, onContinue: noop, onJoin: noop }),
)
const me = renderToStaticMarkup(
  createElement(Me, { stats: null, onCreate: noop, onJoin: noop, onStats: noop }),
)

/** The row the mark is drawn in, and the div above it. */
function lockupOf(markup: string) {
  const mark = markup.indexOf(MARK)
  const row = markup.lastIndexOf('<div', mark)
  return { mark, row, parent: markup.lastIndexOf('<div', row - 1), style: styleOf(tagAt(markup, row)) }
}

/**
 * Both home screens draw the same lockup: the mark, and the wordmark centred on
 * it. The wordmark used to be placed at a `top` of its own, measured against the
 * mark's box, so the two centres could drift apart without anything failing. It
 * is a child of the row the mark fills now, and the two centres are one number
 * by construction; the browser is where that shows (checked against a 390x844
 * render), and what is pinned here is what the browser is given.
 */
describe.each([
  ['01', home],
  ['01m', me],
])('the lockup of %s', (_screen, markup) => {
  it('is the mark and the wordmark in one centred row, the design’s 33 apart', () => {
    const lockup = lockupOf(markup)
    expect(lockup.mark).toBeGreaterThan(-1)
    expect(lockup.style).toMatchObject({ display: 'flex', 'align-items': 'center' })
    // 24 + 27 + 33 = 84, the x design 01 draws the wordmark at.
    expect(designPx(lockup.style.gap)).toBe(33)
  })

  it('gives the wordmark no height of its own', () => {
    const { mark } = lockupOf(markup)
    // The wordmark is drawn at its own 13 and no larger on any glass (`t()`),
    // and a line box of 1 keeps it on the mark's centre.
    expect(markup.slice(mark + MARK.length)).toMatch(
      /^<div style="font-size:min\(13px, calc\(var\(--u\) \* 13\)\);font-weight:700;line-height:1;letter-spacing:0\.22em">PALM POKER<\/div><\/div>/,
    )
  })
})

/**
 * 01 is the one header with a way in. The button used to sit at a `top` of its
 * own — 52, which put its centre 20 below the wordmark's — and nothing made the
 * two agree. It is now the lockup's sibling in one row that centres its
 * children, so the centres are one number by construction, and the row is as
 * tall as the button's tap target rather than the lockup's 27.
 */
describe('the header row of 01', () => {
  const lockup = lockupOf(home)
  const row = styleOf(tagAt(home, lockup.parent))
  const buttonAt = home.indexOf('<button')

  it('places the lockup and the way in in one row, 44 tall, between 24 and 24', () => {
    expect(row).toMatchObject({
      position: 'absolute',
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'space-between',
    })
    expect([designPx(row.left), designPx(row.right), designPx(row.height)]).toEqual([24, 24, 44])
  })

  it('keeps the lockup on the band design 01 draws it at, 40 to 67', () => {
    // The mark is 27 tall and centred in the row, so where the row sits decides
    // the band its top is on.
    expect(designPx(row.top) + (designPx(row.height) - 27) / 2).toBe(40)
  })

  it('makes the button the row’s other child, as tall as the row', () => {
    expect(styleOf(tagAt(home, buttonAt))).toMatchObject({ display: 'flex', 'align-items': 'center' })
    expect(designPx(styleOf(tagAt(home, buttonAt))['min-height'])).toBe(44)
    // The lockup opens and closes one div, so its sibling is at the lockup's own
    // depth — the same parent, and so the same centre.
    expect(divsOpenAt(home, buttonAt)).toBe(divsOpenAt(home, lockup.row))
  })
})

/**
 * 01m has no way in, so its header is the lockup where design 01 draws it. The
 * row 01 groups it in is 01's alone, and must not have moved this screen.
 */
describe('the header of 01m', () => {
  it('draws the lockup at the design’s 40, 27 tall', () => {
    const style = lockupOf(me).style
    expect(style).toMatchObject({ position: 'absolute' })
    expect([designPx(style.left), designPx(style.top), designPx(style.height)]).toEqual([24, 40, 27])
  })
})
