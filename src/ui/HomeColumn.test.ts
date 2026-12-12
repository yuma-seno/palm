import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CardSlot, HomeColumn } from './HomeColumn'

const markup = renderToStaticMarkup(
  createElement(HomeColumn, null, [
    createElement(CardSlot, { key: 'hero', height: 184, children: null }),
    createElement(CardSlot, { key: 'card', height: 118, children: null }),
  ]),
)

/** Every opening tag that carries an inline style, as React wrote it. */
function styled(markup: string): Record<string, string>[] {
  return [...markup.matchAll(/<(\w+) style="([^"]*)"/g)].map((match) => ({
    tag: match[1],
    ...Object.fromEntries(
      match[2]
        .split(';')
        .filter(Boolean)
        .map((declaration) => declaration.split(':') as [string, string]),
    ),
  }))
}

const parts = styled(markup)
const find = (style: (part: Record<string, string>) => boolean) => parts.find(style)

/**
 * What palm-home and palm-home-me are drawn as: one block of cards, every gap
 * the same, the block itself in the middle of the room between the header's line
 * and the foot the install bar occupies (designs/111, checked against a 390x844
 * render). A layout engine is what measures the result; what is pinned here is
 * the structure that produced it, so a card going back to an absolute y — the
 * arrangement from before, which collided with itself on a short screen — fails
 * in this suite rather than only in a rendering nobody repeats.
 */
describe('the column both home screens stack their cards in', () => {
  it('centres the block by two rows of air that can grow and can give way', () => {
    const air = parts.filter((part) => part.flex === '1 1 0')
    expect(air).toHaveLength(2)
    // One above the block and one below it, not both on the same side.
    expect(markup.indexOf('flex:1 1 0')).toBeLessThan(markup.indexOf('flex-direction:column;gap:calc(var(--u) * 20)'))
    expect(markup.lastIndexOf('flex:1 1 0')).toBeGreaterThan(
      markup.indexOf('flex-direction:column;gap:calc(var(--u) * 20)'),
    )
  })

  it('keeps every pair of cards the same 20 apart', () => {
    expect(find((part) => part.gap !== undefined)?.gap).toBe('calc(var(--u) * 20)')
    // No slot carries a distance of its own: the gaps are the block's.
    for (const slot of parts.filter((part) => part.position === 'relative')) {
      expect(slot['margin-top']).toBeUndefined()
    }
  })

  it('centres the block between the header line and the bar at the foot', () => {
    const column = find((part) => part['overflow-y'] === 'auto')
    expect(column).toMatchObject({
      // The line under the header, which is also where the column is clipped.
      'padding-top': 'calc(var(--u) * 84)',
      // The bar's 68, the 2 the mock-up leaves under it, and the safe area.
      'padding-bottom': 'calc(var(--safe-bottom) + calc(var(--u) * 70))',
      'clip-path': 'inset(calc(var(--u) * 84) 0 0 0)',
    })
  })
})
