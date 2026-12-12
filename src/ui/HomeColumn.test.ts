import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CardSlot, HomeColumn, blockScale } from './HomeColumn'
import { FrameContext } from './Stage'

const markup = renderToStaticMarkup(
  createElement(HomeColumn, {
    heights: [184, 118],
    children: [
      createElement(CardSlot, { key: 'hero', height: 184, children: null }),
      createElement(CardSlot, { key: 'card', height: 118, children: null }),
    ],
  }),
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
      // The room ends where the bar begins — its 68, the 2 the mock-up leaves
      // under it, and the safe area — so a block too tall for the frame scrolls
      // in the room above the bar rather than behind it.
      bottom: 'calc(var(--safe-bottom) + calc(var(--u) * 70))',
      'clip-path': 'inset(calc(var(--u) * 84) 0 0 0)',
    })
    expect(column?.['padding-bottom']).toBeUndefined()
  })
})

describe('the block giving way to the room it has', () => {
  const DESIGN_ROOM = 785

  it('draws at the unit the frame gives when the room holds the block', () => {
    // The design's frame: 785 of room under the header, 322 of block, unit 1.
    expect(blockScale(DESIGN_ROOM, 1, 322)).toBe(1)
    // And a frame narrower than the design: the block shrinks with the frame,
    // which is not this function's doing.
    expect(blockScale(642, 0.82, 322)).toBe(1)
  })

  it('gives way as a whole when the room cannot hold the block', () => {
    // 600x600 is a 361x541 frame at 0.926; the bar's foot takes 70 of it off
    // the column, and 01m's block is 490 tall against the 398 left.
    const unit = 361 / 390
    const column = 541 - 70 * unit
    const scale = blockScale(column, unit, 490)
    expect(scale).toBeLessThan(0.9)
    // What the block ends at is the foot of the room, not past it.
    expect(490 * unit * scale).toBeCloseTo(column - 84 * unit, 6)
  })

  it('asks for no room until something has been measured', () => {
    // A render with no layout — a static markup or a first frame — draws the
    // block at the frame's unit rather than at a share of nothing.
    expect(blockScale(0, 0.926, 490)).toBe(1)
  })

  it('hands the block the unit the frame gives, for the room to cut', () => {
    const small = renderToStaticMarkup(
      createElement(FrameContext.Provider, {
        value: { width: 320, height: 509, turned: false },
        children: createElement(HomeColumn, { heights: [184, 118], children: null }),
      }),
    )
    const block = styled(small).find((part) => part['--u'] !== undefined)
    expect(block?.['--u']).toBe(`${320 / 390}px`)
  })
})
