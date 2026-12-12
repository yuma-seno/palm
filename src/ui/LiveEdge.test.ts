import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LiveEdge } from './LiveEdge'

/**
 * The hairline lies on the top edge of the screen it is in, because the screen
 * is what carries the notch's inset (`.screen` in app.css). An offset of its own
 * here would take the inset a second time and put the line under the status bar
 * instead of at it — the browser is where that shows, and what is pinned here is
 * what the browser is given.
 */
describe('the live edge', () => {
  it('lies on the top edge of the screen, which is already below the notch', () => {
    const markup = renderToStaticMarkup(createElement(LiveEdge, { on: true }))
    const box = markup.slice(0, markup.indexOf('>') + 1)
    expect(box).toContain('top:0')
    expect(box).not.toContain('safe-top')
  })
})
