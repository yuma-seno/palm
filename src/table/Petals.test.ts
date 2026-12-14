import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MOTION } from './motion'
import { Petals } from './Petals'

/** The layer as it first paints: every petal is let go, none has moved yet. */
const markup = renderToStaticMarkup(createElement(Petals))

describe('the petals on the phone that won the hand', () => {
  it('is a flurry of petals rather than a screen of confetti', () => {
    expect(markup.match(/<svg/g)).toHaveLength(MOTION.petal.count)
    expect(MOTION.petal.count).toBe(26)
  })

  it('is drawn in the palette, and in nothing else', () => {
    // The accent for most of them and paper for the rest: two colours the screen already
    // has, so the flurry is the hand's, not a new thing arriving on the felt.
    expect(markup).toContain('fill:var(--acc)')
    expect(markup).toContain('fill:var(--fg)')
    expect(markup).not.toMatch(/(fill|stroke):#[0-9a-f]{3,6}/i)
  })

  it('is the same flurry every time, so a re-render is not a reshuffle', () => {
    expect(renderToStaticMarkup(createElement(Petals))).toBe(markup)
  })

  it('starts every petal inside the beat, and is over in under four seconds', () => {
    const delays = [...markup.matchAll(/animation-delay:([\d.]+)ms/g)].map((match) => Number(match[1]))
    expect(delays).toHaveLength(MOTION.petal.count)
    expect(Math.max(...delays)).toBeLessThanOrEqual(MOTION.petal.gap)
    // Past this the layer is gone: a fall that is still going when the next hand
    // is dealt is a screen that will never be still.
    expect(MOTION.petal.fall + MOTION.petal.gap).toBe(3400)
  })

  it('is not in front of anything that is pressed', () => {
    // The layer is `pointer-events: none` (app.css, `.layer`), and it holds no
    // button of its own: the petals fall across the screen, not over its answer.
    expect(markup).not.toContain('<button')
    expect(markup).toContain('class="layer"')
  })
})
